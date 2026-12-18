import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { setActivePinia } from 'pinia';
import { createTestingPinia } from '@pinia/testing';
import { pwnedPassword } from 'hibp';
import { faker } from '@faker-js/faker';
import Password from '@/user/profile_edit/password.vue';
import Alert from '@/common/alert.vue';
import FormButton from '@/common/form_button.vue';
import FormError from '@/common/form_error.vue';
import LoadingSpinner from '@/common/loading_spinner.vue';
import PublicIcon from '@/common/public_icon.vue';
import { apolloClient } from '@/common/apollo';
import { ChangePassword } from '@/user/queries/user.mutation.graphql';
import { UserPasswordValid } from '@/user/queries/user.query.graphql';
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
const changePassword = () => mutationOf(ChangePassword);

let router;
const mountPassword = () => mount(Password, { global: { ...routeGlobals(router), components } });

const fillPasswords = async (wrapper, {
    current = faker.internet.password(),
    password = faker.internet.password({ length: 20 }),
    repeat = password,
} = {}) => {
    await fieldByLabel(wrapper, 'Current password').setValue(current);
    await fieldByLabel(wrapper, 'New password').setValue(password);
    await fieldByLabel(wrapper, 'New password again').setValue(repeat);
};

describe('Change password', () => {
    afterEach(() => {
        vi.useRealTimers();
    });

    beforeEach(async () => {
        setActivePinia(createTestingPinia({ stubActions: false, createSpy: vi.fn }));
        const rootStore = useRootStore();
        rootStore.updateUser({
            userId: faker.string.uuid(),
            email: faker.internet.email(),
            firstName: faker.person.firstName(),
            lastName: faker.person.lastName(),
            roles: [ 'ROLE_USER' ],
        });
        rootStore.ready();
        resetApollo();
        apolloClient.query.mockResolvedValue({ data: { UserPasswordValid: { valid: true } } });
        vi.stubGlobal('alert', vi.fn());
        vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
        pwnedPassword.mockResolvedValue(0);
        router = await createTestRouter([
            'login',
            { name: 'user-recover-initiate', path: '/recover/initiate' },
            { name: 'user-profile-edit', path: '/profile/edit' },
            { name: 'user-profile-edit-password', path: '/profile/password' },
        ]);
        await router.push({ name: 'user-profile-edit-password' });
    });

    it('changes the password & says so, so the user signs in again', async () => {
        // the page goes to sign in after 30 seconds: fake timers so it never fires
        vi.useFakeTimers();
        const wrapper = mountPassword();
        const current = faker.internet.password();
        const password = faker.internet.password({ length: 20 });

        await fillPasswords(wrapper, { current, password });
        await submitForm(wrapper);

        expect(changePassword()).toHaveBeenCalledWith({ user: { currentPassword: current, newPassword: password } });
        expect(normalizedText(wrapper)).toContain('Your password has been updated. You will need to login again.');
        expect(fieldByLabel(wrapper, 'Current password').element.value).toBe('');
        expect(fieldByLabel(wrapper, 'New password').element.value).toBe('');
    });

    it('checks the current password with the server', async () => {
        const wrapper = mountPassword();
        const current = faker.internet.password();

        await fillPasswords(wrapper, { current });
        await submitForm(wrapper);

        expect(apolloClient.query).toHaveBeenCalledWith(expect.objectContaining({
            query: UserPasswordValid,
            variables: { password: current },
        }));
    });

    it('doesn\'t change the password when the current one is wrong', async () => {
        apolloClient.query.mockResolvedValue({ data: { UserPasswordValid: { valid: false } } });
        const wrapper = mountPassword();

        await fillPasswords(wrapper);
        await submitForm(wrapper);

        expect(changePassword()).not.toHaveBeenCalled();
        expect(normalizedText(wrapper)).toContain('This password does not match your current password.');
    });

    it('checks the current password when it\'s submitted, not as it\'s typed', async () => {
        apolloClient.query.mockResolvedValue({ data: { UserPasswordValid: { valid: false } } });
        const wrapper = mountPassword();
        const current = faker.internet.password();

        await fillPasswords(wrapper, { current });
        await submitForm(wrapper);
        await fieldByLabel(wrapper, 'Current password').setValue(`${current}a`);
        await fieldByLabel(wrapper, 'Current password').setValue(`${current}ab`);
        await flushPromises();

        expect(apolloClient.query).toHaveBeenCalledOnce();
        expect(normalizedText(wrapper)).not.toContain('This password does not match your current password.');

        apolloClient.query.mockResolvedValue({ data: { UserPasswordValid: { valid: true } } });
        await submitForm(wrapper);

        expect(apolloClient.query).toHaveBeenCalledTimes(2);
        expect(changePassword()).toHaveBeenCalledOnce();
    });

    it('asks the server again when the same password\'s submitted again', async () => {
        // eg it was changed to this one in another tab
        apolloClient.query.mockResolvedValueOnce({ data: { UserPasswordValid: { valid: false } } });
        const wrapper = mountPassword();
        const current = faker.internet.password();

        await fillPasswords(wrapper, { current });
        await submitForm(wrapper);
        apolloClient.query.mockResolvedValueOnce({ data: { UserPasswordValid: { valid: true } } });
        await submitForm(wrapper);

        expect(apolloClient.query).toHaveBeenCalledTimes(2);
        expect(changePassword()).toHaveBeenCalledWith(expect.objectContaining({
            user: expect.objectContaining({ currentPassword: current }),
        }));
    });

    it('submits after too many incorrect passwords, so the server says when to try again', async () => {
        apolloClient.query.mockRejectedValue(graphQlError('Too many incorrect passwords', 'TOO_MANY_REQUESTS'));
        const wrapper = mountPassword();

        await fillPasswords(wrapper);
        await submitForm(wrapper);

        expect(changePassword()).toHaveBeenCalledOnce();
    });

    it('doesn\'t change the password without the current one', async () => {
        const wrapper = mountPassword();

        await fillPasswords(wrapper, { current: '', password: faker.internet.password({ length: 20 }) });
        await submitForm(wrapper);

        expect(changePassword()).not.toHaveBeenCalled();
        expect(apolloClient.query).not.toHaveBeenCalled();
    });

    it('doesn\'t change the password unless the new ones match', async () => {
        const wrapper = mountPassword();

        await fillPasswords(wrapper, {
            current: faker.internet.password(),
            password: faker.internet.password({ length: 20 }),
            repeat: faker.internet.password({ length: 20 }),
        });
        await submitForm(wrapper);

        expect(changePassword()).not.toHaveBeenCalled();
        expect(normalizedText(wrapper)).toContain('The passwords must match.');
    });

    it('doesn\'t change the password to one that\'s too short', async () => {
        const wrapper = mountPassword();
        const password = faker.internet.password({ length: passwordMinLength - 1 });

        await fillPasswords(wrapper, { password });
        await submitForm(wrapper);

        expect(changePassword()).not.toHaveBeenCalled();
        expect(normalizedText(wrapper)).toContain(`Passwords must be more than ${passwordMinLength} characters.`);
    });

    it('says the new password was rejected by the server, so it can be changed', async () => {
        changePassword().mockRejectedValue(graphQlError('Not allowed', 'PASSWORD_NOT_ALLOWED'));
        const wrapper = mountPassword();

        await fillPasswords(wrapper);
        await submitForm(wrapper);

        expect(normalizedText(wrapper)).toContain('This password is not complex enough or was part of a data breach.');
    });

    it('says when there have been too many incorrect current passwords', async () => {
        changePassword().mockRejectedValue({
            graphQLErrors: [ { message: 'Too many', extensions: { code: 'TOO_MANY_REQUESTS', retryAfter: 720 } } ],
        });
        const wrapper = mountPassword();

        await fillPasswords(wrapper);
        await submitForm(wrapper);

        expect(alert).toHaveBeenCalledWith('Too many incorrect passwords. Please try again in 12 minutes.');
    });

    it('logs any other failure & says so', async () => {
        const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
        changePassword().mockRejectedValue(new Error('Network down'));
        const wrapper = mountPassword();

        await fillPasswords(wrapper);
        await submitForm(wrapper);

        expect(alert).toHaveBeenCalledWith('There was a problem saving your password. Please try again later.');
        expect(consoleError).toHaveBeenCalled();
    });

    it('changes the password once, even when submitted again while saving', async () => {
        let resolve;
        changePassword().mockReturnValue(new Promise((_resolve) => {
            resolve = _resolve;
        }));
        const wrapper = mountPassword();

        await fillPasswords(wrapper);
        await submitForm(wrapper);
        await submitForm(wrapper);
        resolve({});
        await flushPromises();

        expect(changePassword()).toHaveBeenCalledOnce();
    });
});
