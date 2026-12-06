import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import { faker } from '@faker-js/faker';
import FieldInput from '@/common/field_input.vue';

describe('FieldInput', () => {
    it('links the label to the input', () => {
        const wrapper = mount(FieldInput, {
            slots: { default: 'First name' },
        });

        const id = wrapper.get('input').attributes('id');

        expect(id).toBeTruthy();
        expect(wrapper.get('label').attributes('for')).toBe(id);
        expect(wrapper.get('label').text()).toBe('First name');
    });

    it('updates the model', async () => {
        const value = faker.person.firstName();
        const wrapper = mount(FieldInput, {
            props: {
                modelValue: null,
                'onUpdate:modelValue': (modelValue) => wrapper.setProps({ modelValue }),
            },
        });

        await wrapper.get('input').setValue(value);

        expect(wrapper.props('modelValue')).toBe(value);
    });

    it('sets the max length from the validator', () => {
        const wrapper = mount(FieldInput, {
            props: {
                v: { $error: false, $invalid: false, maxLength: { $invalid: false, $params: { max: 50 } } },
            },
        });

        expect(wrapper.get('input').attributes('maxlength')).toBe('50');
    });

    it('shows the validation error', () => {
        const wrapper = mount(FieldInput, {
            props: {
                v: { $error: true, $invalid: true, required: { $invalid: true } },
            },
        });

        expect(wrapper.get('[role="alert"]').text()).toBe('Required');
    });

    it('focuses the input', () => {
        const wrapper = mount(FieldInput, {
            props: { autofocus: true },
            attachTo: document.body,
        });

        expect(document.activeElement).toBe(wrapper.get('input').element);
    });

    it('ignores password managers when autocomplete is off', () => {
        const wrapper = mount(FieldInput, {
            props: { autocomplete: 'off' },
        });

        expect(wrapper.get('input').attributes('data-1p-ignore')).toBe('true');
    });

    it('shows the help', () => {
        const wrapper = mount(FieldInput, {
            slots: { help: 'Your legal name.' },
        });

        expect(wrapper.get('.field-help').text()).toBe('Your legal name.');
    });

    it('emits focus & blur', async () => {
        const wrapper = mount(FieldInput);

        await wrapper.get('input').trigger('focus');
        await wrapper.get('input').trigger('blur');

        expect(wrapper.emitted()).toHaveProperty('focus');
        expect(wrapper.emitted()).toHaveProperty('blur');
    });
});
