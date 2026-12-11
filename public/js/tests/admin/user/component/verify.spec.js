import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { faker } from '@faker-js/faker';
import Verify from '@/admin/user/component/verify.vue';
import { AdminUserVerifyMutation } from '@/admin/queries/user.mutation.graphql';
import { mutationOf, resetApollo } from '@tests/helpers/apollo_composable';

vi.mock('@vue/apollo-composable', async () => await import('@tests/helpers/apollo_composable'));

const userId = faker.string.uuid();
const mountVerify = ({ verified = false, active = true } = {}) => mount(Verify, {
    props: { userId, verified, active },
});
const verifyUser = () => mutationOf(AdminUserVerifyMutation);

describe('Verify', () => {
    beforeEach(() => {
        resetApollo();
        vi.useFakeTimers();
        vi.stubGlobal('alert', vi.fn());
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('offers to verify an active user who isn\'t verified', () => {
        const wrapper = mountVerify();

        expect(wrapper.text()).toBe('Manually Verify User');
    });

    it('doesn\'t offer it to a user who\'s already verified', () => {
        const wrapper = mountVerify({ verified: true });

        expect(wrapper.find('button').exists()).toBe(false);
    });

    it('doesn\'t offer it to an inactive user, who has to be activated first', () => {
        const wrapper = mountVerify({ active: false });

        expect(wrapper.find('button').exists()).toBe(false);
    });

    it('verifies the user, says so & emits verified (not activated)', async () => {
        const wrapper = mountVerify();

        await wrapper.get('button').trigger('click');
        await flushPromises();

        expect(verifyUser()).toHaveBeenCalledWith({ userId });
        expect(wrapper.emitted('verified')).toHaveLength(1);
        expect(wrapper.emitted('activated')).toBeUndefined();
        expect(wrapper.text()).toBe('Verified');
    });

    it('keeps saying Verified for a few seconds after the parent marks the user verified, then hides', async () => {
        const wrapper = mountVerify();

        await wrapper.get('button').trigger('click');
        await flushPromises();
        await wrapper.setProps({ verified: true });

        expect(wrapper.text()).toBe('Verified');

        await vi.advanceTimersByTimeAsync(3000);

        expect(wrapper.find('button').exists()).toBe(false);
    });

    it('says it\'s verifying while it sends, & doesn\'t verify again', async () => {
        let resolve;
        verifyUser().mockReturnValue(new Promise((_resolve) => {
            resolve = _resolve;
        }));
        const wrapper = mountVerify();

        await wrapper.get('button').trigger('click');

        expect(wrapper.text()).toBe('Verifying…');

        await wrapper.get('button').trigger('click');
        resolve({});
        await flushPromises();

        expect(verifyUser()).toHaveBeenCalledOnce();
    });

    it('alerts & logs when verifying fails, emits nothing & goes back to offering it', async () => {
        const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
        verifyUser().mockRejectedValueOnce(new Error('Network down'));
        const wrapper = mountVerify();

        await wrapper.get('button').trigger('click');
        await flushPromises();

        expect(alert).toHaveBeenCalledWith('There was a problem verifying the user. Please try again later.');
        expect(consoleError).toHaveBeenCalled();
        expect(wrapper.emitted('verified')).toBeUndefined();
        expect(wrapper.text()).toBe('Manually Verify User');
    });
});
