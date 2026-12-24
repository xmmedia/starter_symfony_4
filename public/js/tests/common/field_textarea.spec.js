import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import { faker } from '@faker-js/faker';
import FieldTextarea from '@/common/field_textarea.vue';
import { fieldByLabel } from '@tests/helpers/wrapper';

describe('FieldTextarea', () => {
    const mountField = (props = {}, options = {}) => mount(FieldTextarea, {
        props,
        slots: { default: 'Notes', help: 'Only you can see these.' },
        ...options,
    });

    it('updates the model', async () => {
        const wrapper = mountField();
        const notes = faker.lorem.paragraphs(2);

        await fieldByLabel(wrapper, 'Notes').setValue(notes);

        expect(wrapper.emitted('update:modelValue')).toEqual([ [ notes ] ]);
    });

    it('sets the max length from the validator', () => {
        const maxLength = { $invalid: false, $params: { max: 50 } };
        const wrapper = mountField({ v: { $error: false, $invalid: false, maxLength } });

        expect(fieldByLabel(wrapper, 'Notes').attributes('maxlength')).toBe('50');
        expect(fieldByLabel(mountField(), 'Notes').attributes('maxlength')).toBeUndefined();
    });

    it('shows the validation error & help', () => {
        const wrapper = mountField({ v: { $error: true, $invalid: true, required: { $invalid: true } } });

        expect(wrapper.get('[role="alert"]').text()).toBe('Required');
        expect(wrapper.get('.field-help').text()).toBe('Only you can see these.');
    });

    it('focuses the field', () => {
        const wrapper = mountField({ autofocus: true }, { attachTo: document.body });

        expect(document.activeElement).toBe(wrapper.get('textarea').element);
    });
});
