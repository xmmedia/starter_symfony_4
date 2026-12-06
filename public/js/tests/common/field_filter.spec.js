import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { faker } from '@faker-js/faker';
import FieldFilter from '@/common/field_filter.vue';

const mountFilter = (modelValue = null, options = {}) => {
    const wrapper = mount(FieldFilter, {
        props: {
            modelValue,
            'onUpdate:modelValue': (value) => wrapper.setProps({ modelValue: value }),
        },
        attachTo: document.body,
        ...options,
    });

    return wrapper;
};

const clearButton = (wrapper) => wrapper.find('button[aria-label="Clear"]');

describe('FieldFilter', () => {
    it('doesn\'t show the clear button while empty', () => {
        expect(clearButton(mountFilter()).exists()).toBe(false);
        expect(clearButton(mountFilter('')).exists()).toBe(false);
    });

    it('shows the clear button once it has a value', async () => {
        const wrapper = mountFilter();

        await wrapper.get('input').setValue(faker.lorem.word());

        expect(clearButton(wrapper).exists()).toBe(true);
    });

    it('shows the clear button for 0', () => {
        expect(clearButton(mountFilter(0)).exists()).toBe(true);
    });

    it('clears to null & focuses the input', async () => {
        const wrapper = mountFilter(faker.lorem.word());

        await clearButton(wrapper).trigger('click');

        expect(wrapper.props('modelValue')).toBeNull();
        expect(clearButton(wrapper).exists()).toBe(false);
        expect(document.activeElement).toBe(wrapper.get('input').element);
    });

    it('clears on Escape without passing it on', async () => {
        const wrapper = mountFilter(faker.lorem.word());
        const outside = vi.fn();
        document.body.addEventListener('keydown', outside);
        onTestFinished(() => document.body.removeEventListener('keydown', outside));

        const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
        wrapper.get('input').element.dispatchEvent(event);
        await wrapper.vm.$nextTick();

        expect(wrapper.props('modelValue')).toBeNull();
        expect(event.defaultPrevented).toBe(true);
        expect(outside).not.toHaveBeenCalled();
    });

    it('passes Escape on once it\'s empty', async () => {
        const wrapper = mountFilter();
        const outside = vi.fn();
        document.body.addEventListener('keydown', outside);
        onTestFinished(() => document.body.removeEventListener('keydown', outside));

        const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
        wrapper.get('input').element.dispatchEvent(event);

        expect(event.defaultPrevented).toBe(false);
        expect(outside).toHaveBeenCalledOnce();
        expect(wrapper.emitted('update:modelValue')).toBeUndefined();
    });

    it('passes its slots on to the field', () => {
        const wrapper = mountFilter(null, {
            slots: { default: 'Search', help: 'Name or email.' },
        });

        expect(wrapper.get('label').text()).toBe('Search');
        expect(wrapper.get('.field-help').text()).toBe('Name or email.');
    });

    it('turns autocomplete off', () => {
        expect(mountFilter().get('input').attributes('autocomplete')).toBe('off');
    });
});
