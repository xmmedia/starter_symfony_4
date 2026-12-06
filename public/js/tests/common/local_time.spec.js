import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import LocalTime from '@/common/local_time.vue';

describe('LocalTime', () => {
    it('shows the date & time in the local time zone', () => {
        const datetime = new Date(Date.UTC(2026, 8, 22, 20, 5)).toISOString();
        const wrapper = mount(LocalTime, { props: { datetime } });

        expect(wrapper.get('time').attributes('datetime')).toBe(datetime);
        // vitest.config.mjs sets the time zone to America/Edmonton
        expect(wrapper.text()).toMatch(/^2026-09-22\s+14:05$/);
    });

    it('accepts a Date', () => {
        const wrapper = mount(LocalTime, {
            props: { datetime: new Date(2026, 0, 2, 3, 4) },
            slots: { separator: ' at ' },
        });

        expect(wrapper.text()).toMatch(/^2026-01-02\s*at\s*03:04$/);
    });
});
