import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import RecordCount from '@/common/record_count.vue';
import { normalizedText } from '@tests/helpers/wrapper';

describe('RecordCount', () => {
    it('shows the count', () => {
        const wrapper = mount(RecordCount, { props: { count: 3, noun: 'user' } });

        expect(normalizedText(wrapper)).toBe('Showing 3 users');
    });

    it('uses the singular for one', () => {
        const wrapper = mount(RecordCount, { props: { count: 1, noun: 'user' } });

        expect(normalizedText(wrapper)).toBe('Showing 1 user');
    });

    it('shows the total for a paginated list, pluralised by the total', () => {
        const wrapper = mount(RecordCount, { props: { count: 1, total: 1234, noun: 'user' } });

        expect(normalizedText(wrapper)).toBe('Showing 1 of 1,234 users');
    });

    it('shows a total of 0', () => {
        const wrapper = mount(RecordCount, { props: { count: 0, total: 0, noun: 'tax' } });

        expect(normalizedText(wrapper)).toBe('Showing 0 of 0 taxes');
    });
});
