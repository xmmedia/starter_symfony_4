import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { setActivePinia } from 'pinia';
import { createTestingPinia } from '@pinia/testing';
import { pwnedPassword } from 'hibp';
import { faker } from '@faker-js/faker';
import Reset from '@/user/user_recover/reset.vue';
import Alert from '@/common/alert.vue';
import FormButton from '@/common/form_button.vue';
import FormError from '@/common/form_error.vue';
import LoadingSpinner from '@/common/loading_spinner.vue';
import PublicIcon from '@/common/public_icon.vue';
import { UserRecoverReset } from '@/user/queries/user.mutation.graphql';
import { passwordMinLength } from '@/common/validation/user';
import { createTestRouter, routeGlobals } from '@tests/helpers/router';
import { fieldByLabel, graphQlError, normalizedText, submitForm } from '@tests/helpers/wrapper';
import { mutationOf, resetApollo } from '@tests/helpers/apollo_composable';

vi.mock('@vue/apollo-composable', async () => await import('@tests/helpers/apollo_composable'));
vi.mock('@/common/apollo', () => ({
    apolloClient: { query: vi.fn() },
}));
// the password's compromised rule checks haveibeenpwned
vi.mock('hibp', () => ({
    pwnedPassword: vi.fn(),
}));

const components = { Alert, FormButton, FormError, LoadingSpinner, PublicIcon };
const setPassword = () => mutationOf(UserRecoverReset);

let router;
const mountReset = () => mount(Reset, { global: { ...routeGlobals(router), components } });

const fillPasswords = async (wrapper, password, repeat = password) => {
    await fieldByLabel(wrapper, 'New password').setValue(password);
    await fieldByLabel(wrapper, 'New password again').setValue(repeat);
};

describe('Reset password', () => {
    afterEach(() => {
        vi.useRealTimers();
    });

    beforeEach(async () => {
        setActivePinia(createTestingPinia({ stubActions: false, createSpy: vi.fn }));
        resetApollo();
        vi.stubGlobal('alert', vi.fn());
        vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
        pwnedPassword.mockResolvedValue(0);
        router = await createTestRouter([
            'login',
            { name: 'user-recover-initiate', path: '/recover/initiate' },
            { name: 'user-recover-reset', path: '/recover/reset' },
        ]);
        await router.push({ name: 'user-recover-reset' });
    });

    it('shows its own errors, not the browser\'s', () => {
        expect(mountReset().get('form').attributes()).toHaveProperty('novalidate');
    });

    it('sets the new password & says so', async () => {
        const wrapper = mountReset();
        const password = faker.internet.password({ length: 20 });

        await fillPasswords(wrapper, password);
        await submitForm(wrapper);

        expect(setPassword()).toHaveBeenCalledWith({ newPassword: password });
        expect(wrapper.text()).toContain('Your password has been reset.');
        expect(wrapper.find('form').exists()).toBe(false);
    });

    it('takes the user to sign in 5 seconds after the password is set', async () => {
        vi.useFakeTimers();
        const wrapper = mountReset();

        await fillPasswords(wrapper, faker.internet.password({ length: 20 }));
        await submitForm(wrapper);

        expect(router.currentRoute.value.name).toBe('user-recover-reset');

        await vi.advanceTimersByTimeAsync(5000);

        expect(router.currentRoute.value.name).toBe('login');
    });

    it('doesn\'t send a password that\'s too short', async () => {
        const wrapper = mountReset();
        const password = faker.internet.password({ length: passwordMinLength - 1 });

        await fillPasswords(wrapper, password);
        await submitForm(wrapper);

        expect(setPassword()).not.toHaveBeenCalled();
        expect(normalizedText(wrapper)).toContain(`Passwords must be more than ${passwordMinLength} characters.`);
    });

    it('doesn\'t send a password that was in a data breach', async () => {
        pwnedPassword.mockResolvedValue(5);
        const wrapper = mountReset();

        await fillPasswords(wrapper, faker.internet.password({ length: 20 }));
        await submitForm(wrapper);

        expect(setPassword()).not.toHaveBeenCalled();
        expect(normalizedText(wrapper)).toContain('It appears that this password was part of a data breach');
    });

    it('doesn\'t send unless the passwords match', async () => {
        const wrapper = mountReset();

        await fillPasswords(wrapper, faker.internet.password({ length: 20 }), faker.internet.password({ length: 20 }));
        await submitForm(wrapper);

        expect(setPassword()).not.toHaveBeenCalled();
        expect(normalizedText(wrapper)).toContain('The passwords must match.');
    });

    it.each([
        [ 'NOT_FOUND', 'Your reset link is invalid or has expired.' ],
        [ 'LINK_EXPIRED', 'Your link has expired.' ],
    ])('says so when the link is %s, without logging it', async (code, message) => {
        const consoleError = vi.spyOn(console, 'error');
        setPassword().mockRejectedValue(graphQlError('Token', code));
        const wrapper = mountReset();

        await fillPasswords(wrapper, faker.internet.password({ length: 20 }));
        await submitForm(wrapper);

        expect(normalizedText(wrapper)).toContain(message);
        expect(alert).not.toHaveBeenCalled();
        expect(consoleError).not.toHaveBeenCalled();
    });

    it('says the password was rejected by the server, so it can be changed', async () => {
        setPassword().mockRejectedValue(graphQlError('Not allowed', 'PASSWORD_NOT_ALLOWED'));
        const wrapper = mountReset();

        await fillPasswords(wrapper, faker.internet.password({ length: 20 }));
        await submitForm(wrapper);

        expect(normalizedText(wrapper)).toContain('This password is not complex enough or was part of a data breach.');
        expect(wrapper.find('form').exists()).toBe(true);
    });

    it('logs any other failure & says so', async () => {
        const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
        setPassword().mockRejectedValue(new Error('Network down'));
        const wrapper = mountReset();

        await fillPasswords(wrapper, faker.internet.password({ length: 20 }));
        await submitForm(wrapper);

        expect(alert).toHaveBeenCalledWith('There was a problem saving your password. Please try again later.');
        expect(consoleError).toHaveBeenCalled();
    });

    it('sends the password once, even when submitted again while sending', async () => {
        let resolve;
        setPassword().mockReturnValue(new Promise((_resolve) => {
            resolve = _resolve;
        }));
        const wrapper = mountReset();

        await fillPasswords(wrapper, faker.internet.password({ length: 20 }));
        await submitForm(wrapper);
        await submitForm(wrapper);
        resolve({});
        await flushPromises();

        expect(setPassword()).toHaveBeenCalledOnce();
    });
});
