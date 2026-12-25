import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import { faker } from '@faker-js/faker';
import FieldSelectElement from '@/common/field_select_element.vue';

const mountSelect = (props) => mount(FieldSelectElement, { props, attachTo: document.body });

describe('FieldSelectElement', () => {
    it('shows the value', () => {
        const wrapper = mountSelect({ modelValue: 'b', values: { a: 'A', b: 'B' }, hideDefaultOption: true });

        expect(wrapper.get('select').element.value).toBe('b');
    });

    it('shows the default option when there\'s no value', () => {
        const wrapper = mountSelect({ modelValue: null, values: { a: 'A' } });

        expect(wrapper.get('select').element.value).toBe('');
    });

    it('shows the value once its option is added after the select', async () => {
        const wrapper = mountSelect({ modelValue: 'max', values: { thisMonth: 'This Month' }, hideDefaultOption: true });

        await wrapper.setProps({ values: { max: 'Max', thisMonth: 'This Month' } });

        expect(wrapper.get('select').element.value).toBe('max');
    });

    it('shows a number value once its option is added', async () => {
        const id = faker.number.int({ min: 1, max: 1000 });
        const other = { value: id + 1, label: 'Other' };
        const wrapper = mountSelect({ modelValue: id, values: [ other ], hideDefaultOption: true });

        await wrapper.setProps({ values: [ { value: id, label: 'This one' }, other ] });

        expect(wrapper.get('select').element.value).toBe(String(id));
    });

    it('groups the options', async () => {
        const wrapper = mountSelect({
            modelValue: 'b',
            values: [ { value: 'a', label: 'A' }, { label: 'More', options: [ { value: 'b', label: 'B' } ] } ],
        });

        expect(wrapper.findAll('select > option').map((option) => option.text())).toEqual([ '– Select one –', 'A' ]);
        expect(wrapper.get('optgroup').attributes('label')).toBe('More');
        expect(wrapper.findAll('optgroup > option').map((option) => option.text())).toEqual([ 'B' ]);
        expect(wrapper.get('select').element.value).toBe('b');
    });

    it('sends the option picked', async () => {
        const wrapper = mountSelect({ modelValue: 'a', values: { a: 'A', b: 'B' }, hideDefaultOption: true });

        await wrapper.get('select').setValue('b');

        expect(wrapper.emitted('update:modelValue')).toEqual([ [ 'b' ] ]);
    });
});
