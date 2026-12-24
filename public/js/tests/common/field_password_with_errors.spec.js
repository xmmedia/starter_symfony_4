import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import { faker } from '@faker-js/faker';
import FieldPasswordWithErrors from '@/common/field_password_with_errors.vue';
import { fieldByLabel, normalizedText } from '@tests/helpers/wrapper';

describe('FieldPasswordWithErrors', () => {
    const invalid = (rules) => ({ $error: true, $invalid: true, ...rules });

    it('updates the model', async () => {
        const wrapper = mount(FieldPasswordWithErrors, { props: { v: { $error: false, $invalid: false } } });
        const password = faker.internet.password();

        await fieldByLabel(wrapper, 'Password').setValue(password);

        expect(wrapper.emitted('update:modelValue')).toEqual([ [ password ] ]);
        expect(wrapper.find('[role="alert"]').exists()).toBe(false);
    });

    it.each([
        [ 'required', {}, 'A password is required.' ],
        [ 'minLength', { $params: { min: 12 } }, 'Passwords must be more than 12 characters.' ],
        [ 'maxLength', {}, 'The password is too long.' ],
        [ 'sameAs', {}, 'The passwords must match.' ],
        [ 'valid', {}, 'This password does not match your current password.' ],
        [ 'strength', {}, 'This password is not complex enough. Consider adding numbers' ],
        [ 'compromised', {}, 'It appears that this password was part of a data breach' ],
        [ 'allowed', {}, 'This password is not complex enough or was part of a data breach.' ],
    ])('shows the error for %s', (rule, params, message) => {
        const wrapper = mount(FieldPasswordWithErrors, {
            props: { v: invalid({ [rule]: { $invalid: true, ...params } }) },
        });

        expect(normalizedText(wrapper.get('[role="alert"]'))).toContain(message);
    });

    it('shows only the first error', () => {
        const wrapper = mount(FieldPasswordWithErrors, {
            props: { v: invalid({ required: { $invalid: true }, strength: { $invalid: true } }) },
        });

        expect(wrapper.get('[role="alert"]').text()).toBe('A password is required.');
    });
});
