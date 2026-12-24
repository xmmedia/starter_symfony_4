import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import FieldCheckbox from '@/common/field_checkbox.vue';
import { fieldByLabel } from '@tests/helpers/wrapper';

describe('FieldCheckbox', () => {
    const mountField = (props = {}, slots = {}) => {
        const wrapper = mount(FieldCheckbox, {
            props: {
                modelValue: false,
                'onUpdate:modelValue': (modelValue) => wrapper.setProps({ modelValue }),
                ...props,
            },
            slots: { default: 'Active', ...slots },
        });

        return wrapper;
    };

    it('is ticked & unticked', async () => {
        const wrapper = mountField();

        await fieldByLabel(wrapper, 'Active').setValue(true);
        expect(wrapper.props('modelValue')).toBe(true);

        await fieldByLabel(wrapper, 'Active').setValue(false);
        expect(wrapper.props('modelValue')).toBe(false);
    });

    it('is ticked when the model\'s true', () => {
        expect(fieldByLabel(mountField({ modelValue: true }), 'Active').element.checked).toBe(true);
    });

    it('can be disabled', () => {
        expect(fieldByLabel(mountField({ disabled: true }), 'Active').attributes()).toHaveProperty('disabled');
    });

    it('shows the validation error & help', () => {
        const wrapper = mountField(
            { v: { $error: true, $invalid: true, required: { $invalid: true } } },
            { help: 'They can sign in.', required: 'This must be ticked.' },
        );

        expect(wrapper.get('[role="alert"]').text()).toBe('This must be ticked.');
        expect(wrapper.get('.field-help').text()).toBe('They can sign in.');
    });
});
