import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import FieldEmail from '@/common/field_email.vue';
import FieldInput from '@/common/field_input.vue';
import FieldPassword from '@/common/field_password.vue';

// Vue renders false on a non-boolean attribute as "false", & 1Password ignores any field
// with the attribute, so it must only be there when autocomplete is off
describe.each([
    [ 'FieldEmail', FieldEmail ],
    [ 'FieldInput', FieldInput ],
    [ 'FieldPassword', FieldPassword ],
])('%s & 1Password', (name, component) => {
    it('is ignored when autocomplete is off', () => {
        const wrapper = mount(component, { props: { autocomplete: 'off' } });

        expect(wrapper.get('input').attributes('data-1p-ignore')).toBe('true');
    });

    it('is not ignored otherwise', () => {
        const wrapper = mount(component);

        expect(wrapper.get('input').attributes('data-1p-ignore')).toBeUndefined();
    });
});
