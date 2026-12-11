import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { faker } from '@faker-js/faker';
import SendLoginLink from '@/admin/user/component/send_login_link.vue';
import { AdminUserSendLoginLinkMutation } from '@/admin/queries/user.mutation.graphql';
import { mutationOf, resetApollo } from '@tests/helpers/apollo_composable';

vi.mock('@vue/apollo-composable', async () => await import('@tests/helpers/apollo_composable'));

const userId = faker.string.uuid();
const mountSendLoginLink = () => mount(SendLoginLink, { props: { userId } });
const sendLoginLink = () => mutationOf(AdminUserSendLoginLinkMutation);
const loginLinkResult = (success) => ({ data: { AdminUserSendLoginLink: { success } } });

describe('SendLoginLink', () => {
    beforeEach(() => {
        resetApollo();
        sendLoginLink().mockResolvedValue(loginLinkResult(true));
        vi.useFakeTimers();
        vi.stubGlobal('alert', vi.fn());
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('sends the user a login link, says it\'s sent, & can send another after a few seconds', async () => {
        const wrapper = mountSendLoginLink();
        expect(wrapper.text()).toBe('Send Login Link');

        await wrapper.get('button').trigger('click');
        await flushPromises();

        expect(sendLoginLink()).toHaveBeenCalledWith({ userId });
        expect(wrapper.text()).toBe('Login Link Sent');

        await vi.advanceTimersByTimeAsync(3000);

        expect(wrapper.text()).toBe('Send Login Link');
    });

    it('says it\'s sending while it sends, & doesn\'t send another', async () => {
        let resolve;
        sendLoginLink().mockReturnValue(new Promise((_resolve) => {
            resolve = _resolve;
        }));
        const wrapper = mountSendLoginLink();

        await wrapper.get('button').trigger('click');

        expect(wrapper.text()).toBe('Sending Login Link…');

        await wrapper.get('button').trigger('click');
        resolve(loginLinkResult(true));
        await flushPromises();

        expect(sendLoginLink()).toHaveBeenCalledOnce();
    });

    it('alerts, without logging, when the server doesn\'t send the link, & goes back to sending', async () => {
        const consoleError = vi.spyOn(console, 'error');
        sendLoginLink().mockResolvedValueOnce(loginLinkResult(false));
        const wrapper = mountSendLoginLink();

        await wrapper.get('button').trigger('click');
        await flushPromises();

        expect(alert).toHaveBeenCalledWith('There was a problem sending the link. Please try again later.');
        expect(consoleError).not.toHaveBeenCalled();
        expect(wrapper.text()).toBe('Send Login Link');
    });

    it('logs a failed request & says so, the same as an unsuccessful send', async () => {
        const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
        sendLoginLink().mockRejectedValueOnce(new Error('Network down'));
        const wrapper = mountSendLoginLink();

        await wrapper.get('button').trigger('click');
        await flushPromises();

        expect(alert).toHaveBeenCalledWith('There was a problem sending the link. Please try again later.');
        expect(consoleError).toHaveBeenCalled();
        expect(wrapper.text()).toBe('Send Login Link');
    });
});
