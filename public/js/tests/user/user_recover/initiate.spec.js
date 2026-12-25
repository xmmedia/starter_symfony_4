import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { setActivePinia } from 'pinia';
import { createTestingPinia } from '@pinia/testing';
import { faker } from '@faker-js/faker';
import Initiate from '@/user/user_recover/initiate.vue';
import Alert from '@/common/alert.vue';
import FormButton from '@/common/form_button.vue';
import FormError from '@/common/form_error.vue';
import LoadingSpinner from '@/common/loading_spinner.vue';
import PublicIcon from '@/common/public_icon.vue';
import { UserRecoverInitiate } from '@/user/queries/user.mutation.graphql';
import { useRootStore } from '@/user/stores/root';
import { createTestRouter, routeGlobals } from '@tests/helpers/router';
import { fieldByLabel, graphQlError, normalizedText, submitForm } from '@tests/helpers/wrapper';
import { mutationOf, resetApollo } from '@tests/helpers/apollo_composable';

vi.mock('@vue/apollo-composable', async () => await import('@tests/helpers/apollo_composable'));

const components = { Alert, FormButton, FormError, LoadingSpinner, PublicIcon };
const requestReset = () => mutationOf(UserRecoverInitiate);
const emailLabel = 'Enter your email address';

let router;
const mountInitiate = () => mount(Initiate, { global: { ...routeGlobals(router), components } });
const emailField = (wrapper) => fieldByLabel(wrapper, emailLabel);

describe('Initiate password reset', () => {
    beforeEach(async () => {
        setActivePinia(createTestingPinia({ stubActions: false, createSpy: vi.fn }));
        resetApollo();
        vi.stubGlobal('alert', vi.fn());
        vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
        router = await createTestRouter([ 'login', { name: 'user-recover-initiate', path: '/recover/initiate' } ]);
    });

    it('shows its own errors, not the browser\'s', () => {
        expect(mountInitiate().get('form').attributes()).toHaveProperty('novalidate');
    });

    it('sends the email & says the reset link has been emailed', async () => {
        const wrapper = mountInitiate();
        const email = faker.internet.email();

        await emailField(wrapper).setValue(email);
        await submitForm(wrapper);

        expect(requestReset()).toHaveBeenCalledWith({ email });
        expect(wrapper.text()).toContain('A password reset link has been sent by email.');
        expect(wrapper.find('form').exists()).toBe(false);
    });

    it.each([
        [ 'an empty email', '', 'An email is required.' ],
        [ 'an invalid email', 'not-an-email', 'This email is invalid.' ],
    ])('doesn\'t send %s', async (_, email, message) => {
        const wrapper = mountInitiate();

        await emailField(wrapper).setValue(email);
        await submitForm(wrapper);

        expect(requestReset()).not.toHaveBeenCalled();
        expect(normalizedText(wrapper)).toContain(message);
    });

    it('starts with the email from the link', async () => {
        const email = faker.internet.email();
        await router.push({ name: 'user-recover-initiate', query: { email } });
        const wrapper = mountInitiate();
        await flushPromises();

        expect(emailField(wrapper).element.value).toBe(email);
    });

    it('uses the signed in user\'s email', async () => {
        const email = faker.internet.email();
        useRootStore().updateUser({ userId: faker.string.uuid(), email, roles: [ 'ROLE_USER' ] });
        useRootStore().ready();
        const wrapper = mountInitiate();

        await submitForm(wrapper);

        expect(requestReset()).toHaveBeenCalledWith({ email });
    });

    it('doesn\'t offer to return to sign in when signed in', () => {
        useRootStore().updateUser({ userId: faker.string.uuid(), email: faker.internet.email(), roles: [ 'ROLE_USER' ] });
        useRootStore().ready();
        const wrapper = mountInitiate();

        expect(wrapper.find('a[href^="/login"]').exists()).toBe(false);
    });

    it('says there\'s no account for the email, without logging it, & clears that when the email changes', async () => {
        const consoleError = vi.spyOn(console, 'error');
        requestReset().mockRejectedValue(graphQlError('Not found', 'NOT_FOUND'));
        const wrapper = mountInitiate();

        await emailField(wrapper).setValue(faker.internet.email());
        await submitForm(wrapper);

        expect(normalizedText(wrapper)).toContain('An account with that email cannot be found.');
        expect(alert).not.toHaveBeenCalled();
        expect(consoleError).not.toHaveBeenCalled();

        await emailField(wrapper).setValue(faker.internet.email());

        expect(normalizedText(wrapper)).not.toContain('An account with that email cannot be found.');
    });

    it('says a reset was already requested recently', async () => {
        requestReset().mockRejectedValue(graphQlError('Too many', 'TOO_MANY_REQUESTS'));
        const wrapper = mountInitiate();

        await emailField(wrapper).setValue(faker.internet.email());
        await submitForm(wrapper);

        expect(normalizedText(wrapper)).toContain('You have already requested a reset password email.');
        expect(alert).not.toHaveBeenCalled();
    });

    it('logs any other failure & says so', async () => {
        const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
        requestReset().mockRejectedValue(new Error('Network down'));
        const wrapper = mountInitiate();

        await emailField(wrapper).setValue(faker.internet.email());
        await submitForm(wrapper);

        expect(alert).toHaveBeenCalledWith('There was a problem requesting a password reset. Please try again later.');
        expect(consoleError).toHaveBeenCalled();
        expect(emailField(wrapper).element.value).not.toBe('');
    });

    it('sends the request once, even when submitted again while sending', async () => {
        let resolve;
        requestReset().mockReturnValue(new Promise((_resolve) => {
            resolve = _resolve;
        }));
        const wrapper = mountInitiate();

        await emailField(wrapper).setValue(faker.internet.email());
        await submitForm(wrapper);
        await submitForm(wrapper);
        resolve({});
        await flushPromises();

        expect(requestReset()).toHaveBeenCalledOnce();
    });

    it('offers to return to sign in when signed out', () => {
        const wrapper = mountInitiate();

        expect(wrapper.get('a[href^="/login"]').text()).toBe('Return to Sign In');
    });
});
