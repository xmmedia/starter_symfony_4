import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { faker } from '@faker-js/faker';
import SendReset from '@/admin/user/component/send_reset.vue';
import { AdminUserSendResetMutation } from '@/admin/queries/user.mutation.graphql';
import { graphQlError } from '@tests/helpers/wrapper';
import { mutationOf, resetApollo } from '@tests/helpers/apollo_composable';

vi.mock('@vue/apollo-composable', async () => await import('@tests/helpers/apollo_composable'));

const userId = faker.string.uuid();
const mountSendReset = () => mount(SendReset, { props: { userId } });
const sendReset = () => mutationOf(AdminUserSendResetMutation);

describe('SendReset', () => {
    beforeEach(() => {
        resetApollo();
        vi.useFakeTimers();
        vi.stubGlobal('alert', vi.fn());
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('sends the user a password reset, says it\'s sent, & can send another after a few seconds', async () => {
        const wrapper = mountSendReset();

        await wrapper.get('button').trigger('click');
        await flushPromises();

        expect(sendReset()).toHaveBeenCalledWith({ userId });
        expect(wrapper.text()).toBe('Password Reset Sent');

        await vi.advanceTimersByTimeAsync(3000);

        expect(wrapper.text()).toBe('Send Password Reset');
    });

    it('doesn\'t send another while it\'s sending', async () => {
        let resolve;
        sendReset().mockReturnValue(new Promise((_resolve) => {
            resolve = _resolve;
        }));
        const wrapper = mountSendReset();

        await wrapper.get('button').trigger('click');

        expect(wrapper.text()).toBe('Sending Password Reset…');

        await wrapper.get('button').trigger('click');
        resolve({});
        await flushPromises();

        expect(sendReset()).toHaveBeenCalledOnce();
    });

    it('says when too many resets have been asked for, without logging it', async () => {
        const consoleError = vi.spyOn(console, 'error');
        sendReset().mockRejectedValue(graphQlError('Too many requests', 'TOO_MANY_REQUESTS'));
        const wrapper = mountSendReset();

        await wrapper.get('button').trigger('click');
        await flushPromises();

        expect(alert).toHaveBeenCalledWith(expect.stringContaining('Too many password requests have been sent.'));
        expect(consoleError).not.toHaveBeenCalled();
        expect(wrapper.text()).toBe('Send Password Reset');
    });

    it('logs any other failure & says so', async () => {
        const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
        sendReset().mockRejectedValue(new Error('Network down'));
        const wrapper = mountSendReset();

        await wrapper.get('button').trigger('click');
        await flushPromises();

        expect(alert).toHaveBeenCalledWith('There was a problem sending the reset. Please try again later.');
        expect(consoleError).toHaveBeenCalled();
        expect(wrapper.text()).toBe('Send Password Reset');
    });
});
