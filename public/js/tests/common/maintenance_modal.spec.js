import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { faker } from '@faker-js/faker';
import { addDays, set } from 'date-fns';
import Maintenance from '@/common/maintenance.vue';
import { GraphQlErrorCodes } from '@/common/lib';
import { endMaintenance, maintenance, startMaintenance } from '@/common/maintenance';
import { restoreDomStubs, stubDom } from '@tests/helpers/components_dom';
import { buttonByText } from '@tests/helpers/wrapper';

const CHECK_INTERVAL = 2 * 60 * 1000;
// how long the modal takes to close
const MODAL_CLOSE = 1000;

describe('the maintenance modal', () => {
    let message;
    let down;
    let visibility;

    const tick = (ms = 0) => vi.advanceTimersByTimeAsync(ms);
    const mountInMaintenance = async (until = null) => {
        const wrapper = mount(Maintenance, { attachTo: document.body });
        startMaintenance({ message, until });
        await tick();

        return wrapper;
    };
    const setVisibility = async (state) => {
        visibility.mockReturnValue(state);
        document.dispatchEvent(new Event('visibilitychange'));
        await tick();
    };

    beforeAll(stubDom);
    afterAll(restoreDomStubs);

    beforeEach(() => {
        vi.useFakeTimers();
        message = faker.lorem.sentence();
        down = true;
        visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
        vi.stubGlobal('fetch', vi.fn(async () => {
            if (down) {
                const error = { message, extensions: { code: GraphQlErrorCodes.MAINTENANCE } };

                return { ok: false, status: 503, json: async () => ({ errors: [ error ] }) };
            }

            return { ok: true, status: 200, json: async () => ({ userId: null, remaining: null }) };
        }));
    });

    afterEach(() => {
        endMaintenance();
        vi.useRealTimers();
    });

    it('is only shown during maintenance', async () => {
        const wrapper = mount(Maintenance);
        await tick(CHECK_INTERVAL);

        expect(wrapper.text()).toBe('');
        expect(fetch).not.toHaveBeenCalled();
    });

    it('shows the message, without a time when there isn\'t one', async () => {
        const wrapper = await mountInMaintenance();

        expect(wrapper.get('dialog').text()).toContain(message);
        expect(wrapper.text()).not.toContain('We expect to be back');
    });

    it('shows the time it\'s expected to be over, with the date if it isn\'t today', async () => {
        const today = set(new Date(2026, 5, 15), { hours: 12 });
        vi.setSystemTime(today);
        const until = set(today, { hours: 15, minutes: 30 });
        const wrapper = await mountInMaintenance(until.toISOString());

        expect(wrapper.text()).toContain('We expect to be back around 3:30 pm.');

        startMaintenance({ message, until: addDays(until, 1).toISOString() });
        await tick();

        expect(wrapper.text()).toContain('We expect to be back around Jun 16 at 3:30 pm.');
    });

    it('says it\'s still on when they check & closes once it\'s over', async () => {
        const wrapper = await mountInMaintenance();
        expect(wrapper.text()).not.toContain('We\'re not back yet.');

        await buttonByText(wrapper, 'Check now').trigger('click');
        await tick();
        expect(wrapper.text()).toContain('We\'re not back yet.');

        down = false;
        await buttonByText(wrapper, 'Check now').trigger('click');
        await tick();

        expect(maintenance.value).toBeNull();
        expect(wrapper.text()).toBe('');
    });

    it('is still on when the check fails, eg their connection\'s down', async () => {
        const wrapper = await mountInMaintenance();
        fetch.mockRejectedValueOnce(new TypeError('Failed to fetch'));

        await buttonByText(wrapper, 'Check now').trigger('click');
        await tick();

        expect(wrapper.text()).toContain('We\'re not back yet.');
    });

    it('checks every 2 minutes, until it\'s over', async () => {
        const wrapper = await mountInMaintenance();

        await tick(CHECK_INTERVAL - 1);
        expect(fetch).not.toHaveBeenCalled();
        await tick(1);
        expect(fetch).toHaveBeenCalledOnce();

        down = false;
        await tick(CHECK_INTERVAL);
        expect(wrapper.text()).toBe('');

        await tick(CHECK_INTERVAL * 2);
        expect(fetch).toHaveBeenCalledTimes(2);
    });

    it('doesn\'t check while the page is hidden, but does when they return', async () => {
        await mountInMaintenance();

        await setVisibility('hidden');
        await tick(CHECK_INTERVAL * 2);
        expect(fetch).not.toHaveBeenCalled();

        await setVisibility('visible');
        expect(fetch).toHaveBeenCalledOnce();
    });

    it('is a banner once it\'s dismissed, which a check doesn\'t reopen', async () => {
        const wrapper = await mountInMaintenance();

        // a second Escape closes a dialog that doesn't allow it
        wrapper.get('dialog').element.close();
        await tick(MODAL_CLOSE);
        expect(wrapper.find('dialog').exists()).toBe(false);
        expect(wrapper.get('[role="alert"]').text()).toContain('We\'re doing some maintenance.');

        await buttonByText(wrapper, 'Check now').trigger('click');
        await tick();
        expect(wrapper.find('dialog').exists()).toBe(false);

        down = false;
        await buttonByText(wrapper, 'Check now').trigger('click');
        await tick();
        expect(wrapper.text()).toBe('');
    });
});
