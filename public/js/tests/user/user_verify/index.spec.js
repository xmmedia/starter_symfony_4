import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { setActivePinia } from 'pinia';
import { createTestingPinia } from '@pinia/testing';
import { faker } from '@faker-js/faker';
import Verify from '@/user/user_verify/index.vue';
import FormError from '@/common/form_error.vue';
import LoadingSpinner from '@/common/loading_spinner.vue';
import { UserVerify } from '@/user/queries/user.mutation.graphql';
import { useRootStore } from '@/user/stores/root';
import { createTestRouter, routeGlobals } from '@tests/helpers/router';
import { graphQlError, normalizedText } from '@tests/helpers/wrapper';
import { mutationOf, resetApollo } from '@tests/helpers/apollo_composable';

vi.mock('@vue/apollo-composable', async () => await import('@tests/helpers/apollo_composable'));

const components = { FormError, LoadingSpinner };
const verify = () => mutationOf(UserVerify);

let router;
const mountVerify = () => mount(Verify, { global: { ...routeGlobals(router), components } });

describe('Verify account', () => {
    afterEach(() => {
        vi.useRealTimers();
    });

    beforeEach(async () => {
        setActivePinia(createTestingPinia({ stubActions: false, createSpy: vi.fn }));
        resetApollo();
        vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
        router = await createTestRouter([
            'login',
            { name: 'user-recover-initiate', path: '/recover/initiate' },
            { name: 'user-verify', path: '/verify' },
        ]);
        await router.push({ name: 'user-verify' });
    });

    it('verifies the account on load & says so', async () => {
        const wrapper = mountVerify();
        await flushPromises();

        expect(verify()).toHaveBeenCalledOnce();
        expect(wrapper.text()).toContain('Your account has been verified. You can now sign in.');
    });

    it('takes the user to sign in 5 seconds after verifying', async () => {
        vi.useFakeTimers();
        mountVerify();
        await flushPromises();

        expect(router.currentRoute.value.name).toBe('user-verify');

        await vi.advanceTimersByTimeAsync(5000);

        expect(router.currentRoute.value.name).toBe('login');
    });

    it('says the link is invalid & offers to sign in, without logging it', async () => {
        const consoleError = vi.spyOn(console, 'error');
        verify().mockRejectedValue(graphQlError('Not found', 'NOT_FOUND'));
        const wrapper = mountVerify();
        await flushPromises();

        expect(normalizedText(wrapper)).toContain('Your activation link is invalid.');
        expect(wrapper.findAll('a[href^="/login"]').map((link) => link.text())).toContain('Sign In');
        expect(consoleError).not.toHaveBeenCalled();
    });

    it('says the link has expired & offers a reset link, without logging it', async () => {
        const consoleError = vi.spyOn(console, 'error');
        verify().mockRejectedValue(graphQlError('Expired', 'LINK_EXPIRED'));
        const wrapper = mountVerify();
        await flushPromises();

        expect(normalizedText(wrapper)).toContain('Your verification link has expired.');
        expect(wrapper.get('a[href^="/recover/initiate"]').text()).toBe('requesting a link to reset your password');
        expect(consoleError).not.toHaveBeenCalled();
    });

    it('logs any other failure & says there was a problem', async () => {
        const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
        verify().mockRejectedValue(new Error(faker.lorem.sentence()));
        const wrapper = mountVerify();
        await flushPromises();

        expect(normalizedText(wrapper)).toContain('There was a problem verifying your account. Please try again later.');
        expect(consoleError).toHaveBeenCalled();
    });

    it('doesn\'t verify again when signed in, & goes to sign in instead', async () => {
        useRootStore().updateUser({ userId: faker.string.uuid(), email: faker.internet.email(), roles: [ 'ROLE_USER' ] });
        useRootStore().ready();
        mountVerify();
        await flushPromises();

        expect(verify()).not.toHaveBeenCalled();
        expect(router.currentRoute.value.name).toBe('login');
    });
});
