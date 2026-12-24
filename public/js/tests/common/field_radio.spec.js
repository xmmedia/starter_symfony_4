import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import FieldRadio from '@/common/field_radio.vue';
import { fieldByLabel } from '@tests/helpers/wrapper';

describe('FieldRadio', () => {
    const mountField = (props = {}, slots = {}) => mount(FieldRadio, {
        props: { name: 'terms', ...props },
        slots: { default: 'Agree', ...slots },
    });

    it('updates the model when it\'s chosen', async () => {
        const wrapper = mountField();
        const radio = fieldByLabel(wrapper, 'Agree');
        expect(radio.element.checked).toBe(false);
        expect(radio.attributes('name')).toBe('terms');

        await radio.setValue(true);

        expect(wrapper.emitted('update:modelValue')).toEqual([ [ true ] ]);
    });

    it('is chosen when the model\'s its value', () => {
        expect(fieldByLabel(mountField({ modelValue: true }), 'Agree').element.checked).toBe(true);
    });

    it('shows the validation error & help', () => {
        const wrapper = mountField(
            { v: { $error: true, $invalid: true, required: { $invalid: true } } },
            { help: 'Read them first.' },
        );

        expect(wrapper.get('[role="alert"]').text()).toBe('Required');
        expect(wrapper.get('.field-help').text()).toBe('Read them first.');
    });
});
