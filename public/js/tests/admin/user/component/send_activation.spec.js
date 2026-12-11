import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { faker } from '@faker-js/faker';
import SendActivation from '@/admin/user/component/send_activation.vue';
import { AdminUserSendActivationMutation } from '@/admin/queries/user.mutation.graphql';
import { graphQlError } from '@tests/helpers/wrapper';
import { mutationOf, resetApollo } from '@tests/helpers/apollo_composable';

vi.mock('@vue/apollo-composable', async () => await import('@tests/helpers/apollo_composable'));

const userId = faker.string.uuid();
const mountSendActivation = () => mount(SendActivation, { props: { userId } });
const sendActivation = () => mutationOf(AdminUserSendActivationMutation);

describe('SendActivation', () => {
    beforeEach(() => {
        resetApollo();
        vi.useFakeTimers();
        vi.stubGlobal('alert', vi.fn());
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('sends the user an activation email, says it\'s sent, & can resend after a few seconds', async () => {
        const wrapper = mountSendActivation();
        expect(wrapper.text()).toBe('Resend Activation Email');

        await wrapper.get('button').trigger('click');
        await flushPromises();

        expect(sendActivation()).toHaveBeenCalledWith({ userId });
        expect(wrapper.text()).toBe('Activation Email Sent');

        await vi.advanceTimersByTimeAsync(3000);

        expect(wrapper.text()).toBe('Resend Activation Email');
    });

    it('says it\'s sending while it sends, & doesn\'t send another', async () => {
        let resolve;
        sendActivation().mockReturnValue(new Promise((_resolve) => {
            resolve = _resolve;
        }));
        const wrapper = mountSendActivation();

        await wrapper.get('button').trigger('click');

        expect(wrapper.text()).toBe('Sending Activation Email…');

        await wrapper.get('button').trigger('click');
        resolve({});
        await flushPromises();

        expect(sendActivation()).toHaveBeenCalledOnce();
    });

    it('says when too many links have been sent, without logging it, & goes back to resending', async () => {
        const consoleError = vi.spyOn(console, 'error');
        sendActivation().mockRejectedValueOnce(graphQlError('Too many requests', 'TOO_MANY_REQUESTS'));
        const wrapper = mountSendActivation();

        await wrapper.get('button').trigger('click');
        await flushPromises();

        expect(alert).toHaveBeenCalledWith(
            'Too many activation links have been sent. Only 1 link can be sent every hour. Please try again later.',
        );
        expect(consoleError).not.toHaveBeenCalled();
        expect(wrapper.text()).toBe('Resend Activation Email');
    });

    it('logs any other failure & says so, without the too many message', async () => {
        const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
        sendActivation().mockRejectedValueOnce(graphQlError('Forbidden', 'FORBIDDEN'));
        const wrapper = mountSendActivation();

        await wrapper.get('button').trigger('click');
        await flushPromises();

        expect(alert).toHaveBeenCalledWith('There was a problem sending the activation link. Please try again later.');
        expect(consoleError).toHaveBeenCalled();
        expect(wrapper.text()).toBe('Resend Activation Email');
    });
});
