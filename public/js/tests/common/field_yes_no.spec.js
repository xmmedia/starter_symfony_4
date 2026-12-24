import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import FieldYesNo from '@/common/field_yes_no.vue';
import { fieldByLabel } from '@tests/helpers/wrapper';

describe('FieldYesNo', () => {
    it('updates the model with YES or NO', async () => {
        const wrapper = mount(FieldYesNo, {
            props: { 'onUpdate:modelValue': (modelValue) => wrapper.setProps({ modelValue }) },
            slots: { default: 'Subscribed?' },
        });
        expect(wrapper.get('legend').text()).toBe('Subscribed?');
        expect(wrapper.findAll('input:checked')).toHaveLength(0);

        await fieldByLabel(wrapper, 'Yes').setValue(true);
        expect(wrapper.props('modelValue')).toBe('YES');

        await fieldByLabel(wrapper, 'No').setValue(true);
        expect(wrapper.props('modelValue')).toBe('NO');
        expect(fieldByLabel(wrapper, 'Yes').element.checked).toBe(false);
    });

    it('shows the validation error', () => {
        const wrapper = mount(FieldYesNo, {
            props: { v: { $error: true, $invalid: true, required: { $invalid: true } } },
        });

        expect(wrapper.get('[role="alert"]').text()).toBe('Required');
    });
});
