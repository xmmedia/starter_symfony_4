import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { reactive } from 'vue';
import { flushPromises, mount } from '@vue/test-utils';
import { faker } from '@faker-js/faker';
import FilterForm from '@/admin/auth_log/component/filter_form.vue';
import { buttonByText, fieldByLabel, hasLabel } from '@tests/helpers/wrapper';

describe('the auth log\'s filters', () => {
    const mountForm = async (filters = {}) => {
        const wrapper = mount(FilterForm, {
            props: {
                modelValue: reactive({
                    q: null,
                    eventType: 'ALL',
                    dateRange: 'ALL',
                    customDateFrom: null,
                    customDateTo: null,
                    ...filters,
                }),
            },
        });
        await flushPromises();

        return wrapper;
    };
    const filtersOf = (wrapper) => wrapper.props('modelValue');
    const selectRange = async (wrapper, range) => {
        await fieldByLabel(wrapper, 'Date').setValue(range);
        await flushPromises();
    };
    // the flatpickr instance it attaches to the input
    const picker = (wrapper) => fieldByLabel(wrapper, 'Custom Range').element._flatpickr;

    beforeEach(() => {
        // only the date: the date picker & Vue need the timers
        vi.useFakeTimers({ toFake: [ 'Date' ] });
        vi.setSystemTime(new Date(2026, 5, 15, 14, 30));
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('changes the filters', async () => {
        const wrapper = await mountForm();
        const email = faker.internet.email();

        await fieldByLabel(wrapper, 'Email').setValue(email);
        await fieldByLabel(wrapper, 'Failed').setValue(true);

        expect(filtersOf(wrapper)).toMatchObject({ q: email, eventType: 'login_failed' });
    });

    it('emits reset', async () => {
        const wrapper = await mountForm();

        await buttonByText(wrapper, 'Reset').trigger('click');

        expect(wrapper.emitted('reset')).toHaveLength(1);
    });

    it.each([
        [ 'LAST_HOUR', /Jun 15, 2026 at 13:30 – Jun 15, 2026 at 14:30/ ],
        [ 'LAST_24H', /Jun 14, 2026 at 14:30 – Jun 15, 2026 at 14:30/ ],
        [ 'LAST_WEEK', /Jun 8, 2026 at 14:30 – Jun 15, 2026 at 14:30/ ],
        [ 'LAST_MONTH', /May 16, 2026 at 14:30 – Jun 15, 2026 at 14:30/ ],
    ])('shows the dates for %s', async (range, expected) => {
        const wrapper = await mountForm();
        expect(wrapper.find('.field-help').exists()).toBe(false);

        await selectRange(wrapper, range);

        expect(filtersOf(wrapper).dateRange).toBe(range);
        expect(wrapper.get('.field-help').text()).toMatch(expected);
        expect(hasLabel(wrapper, 'Custom Range')).toBe(false);
    });

    describe('a custom range', () => {
        const custom = { dateRange: 'CUSTOM', customDateFrom: '2026-06-01', customDateTo: '2026-06-10' };

        it('is set once both dates are picked', async () => {
            const wrapper = await mountForm();
            await selectRange(wrapper, 'CUSTOM');

            picker(wrapper).setDate([ '2026-06-01' ], true);
            expect(filtersOf(wrapper)).toMatchObject({ customDateFrom: null, customDateTo: null });

            picker(wrapper).setDate([ '2026-06-01', '2026-06-10' ], true);
            expect(filtersOf(wrapper)).toMatchObject(custom);
        });

        it('is shown when the page loads with one', async () => {
            const wrapper = await mountForm(custom);

            expect(fieldByLabel(wrapper, 'Custom Range').element.value).toBe('2026-06-01 to 2026-06-10');
        });

        it('follows the filters, eg from the back button', async () => {
            const wrapper = await mountForm(custom);

            Object.assign(filtersOf(wrapper), { customDateFrom: '2026-05-01', customDateTo: '2026-05-02' });
            await flushPromises();

            expect(fieldByLabel(wrapper, 'Custom Range').element.value).toBe('2026-05-01 to 2026-05-02');
        });

        it('is cleared when another range is chosen', async () => {
            const wrapper = await mountForm(custom);

            await selectRange(wrapper, 'LAST_WEEK');

            expect(filtersOf(wrapper)).toMatchObject({ customDateFrom: null, customDateTo: null });
            expect(hasLabel(wrapper, 'Custom Range')).toBe(false);
        });

        it('removes its calendar from the page with the form', async () => {
            const wrapper = await mountForm(custom);
            expect(document.querySelector('.flatpickr-calendar')).not.toBeNull();

            wrapper.unmount();

            expect(document.querySelector('.flatpickr-calendar')).toBeNull();
        });
    });
});
