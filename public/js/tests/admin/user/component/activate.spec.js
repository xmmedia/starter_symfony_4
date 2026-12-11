import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { faker } from '@faker-js/faker';
import Activate from '@/admin/user/component/activate.vue';
import { AdminUserActivateMutation } from '@/admin/queries/user.mutation.graphql';
import { graphQlError } from '@tests/helpers/wrapper';
import { mutationOf, resetApollo } from '@tests/helpers/apollo_composable';

vi.mock('@vue/apollo-composable', async () => await import('@tests/helpers/apollo_composable'));

const userId = faker.string.uuid();
const mountActivate = (active) => mount(Activate, { props: { userId, active } });
const activateUser = () => mutationOf(AdminUserActivateMutation);

describe('Activate', () => {
    beforeEach(() => {
        resetApollo();
        vi.useFakeTimers();
        vi.stubGlobal('alert', vi.fn());
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('activates an inactive user, says so & emits activated', async () => {
        const wrapper = mountActivate(false);
        expect(wrapper.text()).toBe('Activate User');

        await wrapper.get('button').trigger('click');
        await flushPromises();

        expect(activateUser()).toHaveBeenCalledWith({ user: { userId, action: 'activate' } });
        expect(wrapper.emitted('activated')).toHaveLength(1);
        expect(wrapper.emitted('deactivated')).toBeUndefined();
        expect(wrapper.text()).toBe('Activated');
    });

    it('deactivates an active user, says so & emits deactivated', async () => {
        const wrapper = mountActivate(true);
        expect(wrapper.text()).toBe('Deactivate User');

        await wrapper.get('button').trigger('click');
        await flushPromises();

        expect(activateUser()).toHaveBeenCalledWith({ user: { userId, action: 'deactivate' } });
        expect(wrapper.emitted('deactivated')).toHaveLength(1);
        expect(wrapper.emitted('activated')).toBeUndefined();
        expect(wrapper.text()).toBe('Deactivated');
    });

    it('says it\'s deactivating while it sends, & doesn\'t send another', async () => {
        let resolve;
        activateUser().mockReturnValue(new Promise((_resolve) => {
            resolve = _resolve;
        }));
        const wrapper = mountActivate(true);

        await wrapper.get('button').trigger('click');

        expect(wrapper.text()).toBe('Deactivating…');

        await wrapper.get('button').trigger('click');
        resolve({});
        await flushPromises();

        expect(activateUser()).toHaveBeenCalledOnce();
    });

    it('goes back to the label for the user\'s active state once reset, so it follows the parent\'s update', async () => {
        const wrapper = mountActivate(false);

        await wrapper.get('button').trigger('click');
        await flushPromises();
        await wrapper.setProps({ active: true });

        expect(wrapper.text()).toBe('Activated');

        await vi.advanceTimersByTimeAsync(3000);

        expect(wrapper.text()).toBe('Deactivate User');
    });

    it('alerts & logs when the change fails, emits nothing & keeps the user\'s state, so it can be tried again', async () => {
        const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
        activateUser().mockRejectedValueOnce(graphQlError('Forbidden', 'FORBIDDEN'));
        const wrapper = mountActivate(false);

        await wrapper.get('button').trigger('click');
        await flushPromises();

        expect(alert).toHaveBeenCalledWith('There was a problem toggling the active state. Please try again later.');
        expect(consoleError).toHaveBeenCalled();
        expect(wrapper.emitted('activated')).toBeUndefined();
        expect(wrapper.text()).toBe('Activate User');

        await wrapper.get('button').trigger('click');
        await flushPromises();

        expect(activateUser()).toHaveBeenCalledTimes(2);
        expect(wrapper.emitted('activated')).toHaveLength(1);
    });
});
