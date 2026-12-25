import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { setActivePinia } from 'pinia';
import { createTestingPinia } from '@pinia/testing';
import { pwnedPassword } from 'hibp';
import { faker } from '@faker-js/faker';
import Activate from '@/user/user_activate/index.vue';
import Alert from '@/common/alert.vue';
import FormButton from '@/common/form_button.vue';
import FormError from '@/common/form_error.vue';
import LoadingSpinner from '@/common/loading_spinner.vue';
import PublicIcon from '@/common/public_icon.vue';
import { UserActivate } from '@/user/queries/user.mutation.graphql';
import { useRootStore } from '@/user/stores/root';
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
const activate = () => mutationOf(UserActivate);

let router;
const mountActivate = () => mount(Activate, { global: { ...routeGlobals(router), components } });

const fillPasswords = async (wrapper, password, repeat = password) => {
    await fieldByLabel(wrapper, 'Password').setValue(password);
    await fieldByLabel(wrapper, 'Password again').setValue(repeat);
};

describe('Activate account', () => {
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
            { name: 'user-activate', path: '/activate' },
        ]);
        await router.push({ name: 'user-activate' });
    });

    it('shows its own errors, not the browser\'s', () => {
        expect(mountActivate().get('form').attributes()).toHaveProperty('novalidate');
    });

    it('sets the password the account is activated with & says so', async () => {
        const wrapper = mountActivate();
        const password = faker.internet.password({ length: 20 });

        await fillPasswords(wrapper, password);
        await submitForm(wrapper);

        expect(activate()).toHaveBeenCalledWith({ password });
        expect(wrapper.text()).toContain('Your account is now active.');
        expect(wrapper.find('form').exists()).toBe(false);
    });

    it('activates once, even when submitted again while sending', async () => {
        const wrapper = mountActivate();
        await fillPasswords(wrapper, faker.internet.password({ length: 20 }));

        wrapper.get('form').trigger('submit');
        await submitForm(wrapper);

        expect(activate()).toHaveBeenCalledOnce();
    });

    it('takes the user to sign in 5 seconds after activating', async () => {
        vi.useFakeTimers();
        const wrapper = mountActivate();

        await fillPasswords(wrapper, faker.internet.password({ length: 20 }));
        await submitForm(wrapper);

        expect(router.currentRoute.value.name).toBe('user-activate');

        await vi.advanceTimersByTimeAsync(5000);

        expect(router.currentRoute.value.name).toBe('login');
    });

    it('doesn\'t send a password that\'s too short', async () => {
        const wrapper = mountActivate();

        await fillPasswords(wrapper, faker.internet.password({ length: passwordMinLength - 1 }));
        await submitForm(wrapper);

        expect(activate()).not.toHaveBeenCalled();
        expect(normalizedText(wrapper)).toContain(`Passwords must be more than ${passwordMinLength} characters.`);
    });

    it('doesn\'t send unless the passwords match', async () => {
        const wrapper = mountActivate();

        await fillPasswords(wrapper, faker.internet.password({ length: 20 }), faker.internet.password({ length: 20 }));
        await submitForm(wrapper);

        expect(activate()).not.toHaveBeenCalled();
        expect(normalizedText(wrapper)).toContain('The passwords must match.');
    });

    it('says the link is invalid, without logging it', async () => {
        const consoleError = vi.spyOn(console, 'error');
        activate().mockRejectedValue(graphQlError('Not found', 'NOT_FOUND'));
        const wrapper = mountActivate();

        await fillPasswords(wrapper, faker.internet.password({ length: 20 }));
        await submitForm(wrapper);

        expect(normalizedText(wrapper)).toContain('Your activation link is invalid.');
        expect(alert).not.toHaveBeenCalled();
        expect(consoleError).not.toHaveBeenCalled();
    });

    it('says the link has expired, without logging it', async () => {
        const consoleError = vi.spyOn(console, 'error');
        activate().mockRejectedValue(graphQlError('Expired', 'LINK_EXPIRED'));
        const wrapper = mountActivate();

        await fillPasswords(wrapper, faker.internet.password({ length: 20 }));
        await submitForm(wrapper);

        expect(normalizedText(wrapper)).toContain('Your link has expired. Please contact an administrator.');
        expect(alert).not.toHaveBeenCalled();
        expect(consoleError).not.toHaveBeenCalled();
    });

    it('says the password was rejected by the server, so it can be changed', async () => {
        activate().mockRejectedValue(graphQlError('Not allowed', 'PASSWORD_NOT_ALLOWED'));
        const wrapper = mountActivate();

        await fillPasswords(wrapper, faker.internet.password({ length: 20 }));
        await submitForm(wrapper);

        expect(normalizedText(wrapper)).toContain('This password is not complex enough or was part of a data breach.');
        expect(wrapper.find('form').exists()).toBe(true);
    });

    it('logs any other failure & says so', async () => {
        const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
        activate().mockRejectedValue(new Error('Network down'));
        const wrapper = mountActivate();

        await fillPasswords(wrapper, faker.internet.password({ length: 20 }));
        await submitForm(wrapper);

        expect(alert).toHaveBeenCalledWith('There was a problem activating your account. Please try again later.');
        expect(consoleError).toHaveBeenCalled();
    });

    it('goes to sign in, not the form, when already signed in', async () => {
        const user = { userId: faker.string.uuid(), email: faker.internet.email(), roles: [ 'ROLE_USER' ] };
        useRootStore().updateUser(user);
        useRootStore().ready();

        mountActivate();
        await flushPromises();

        expect(router.currentRoute.value.name).toBe('login');
    });
});
