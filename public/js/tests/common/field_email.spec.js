import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import { faker } from '@faker-js/faker';
import FieldEmail from '@/common/field_email.vue';
import { fieldByLabel } from '@tests/helpers/wrapper';

describe('FieldEmail', () => {
    const mountField = (props = {}) => {
        const wrapper = mount(FieldEmail, {
            attachTo: document.body,
            props: {
                modelValue: null,
                'onUpdate:modelValue': (modelValue) => wrapper.setProps({ modelValue }),
                ...props,
            },
        });

        return wrapper;
    };
    // enters the email & leaves the field
    const enter = async (wrapper, email) => {
        await fieldByLabel(wrapper, 'Email').setValue(email);
        await fieldByLabel(wrapper, 'Email').trigger('blur');
    };

    it('updates the model', async () => {
        const wrapper = mountField();
        const email = faker.internet.email({ provider: 'example.com' });

        await enter(wrapper, email);

        expect(wrapper.props('modelValue')).toBe(email);
        expect(wrapper.text()).not.toContain('Did you mean');
    });

    it.each([
        [ 'required', 'An email is required.' ],
        [ 'email', 'This email is invalid.' ],
        [ 'unique', 'This email has already been used.' ],
    ])('shows the error for %s', (rule, message) => {
        const wrapper = mountField({ v: { $error: true, $invalid: true, [rule]: { $invalid: true } } });

        expect(wrapper.get('[role="alert"]').text()).toBe(message);
    });

    it('shows no error until the field\'s been changed', () => {
        const wrapper = mountField({ v: { $error: false, $invalid: true, required: { $invalid: true } } });

        expect(wrapper.find('[role="alert"]').exists()).toBe(false);
    });

    describe('suggesting a correction', () => {
        const name = faker.string.alpha({ length: 8, casing: 'lower' });

        it('uses it & goes back to the field', async () => {
            const wrapper = mountField();
            await enter(wrapper, name + '@gmial.com');
            expect(wrapper.text()).toContain('Did you mean');

            await wrapper.get('button').trigger('click');

            expect(wrapper.props('modelValue')).toBe(name + '@gmail.com');
            expect(wrapper.text()).not.toContain('Did you mean');
            expect(document.activeElement).toBe(fieldByLabel(wrapper, 'Email').element);
        });

        it('goes once the email\'s corrected or cleared', async () => {
            const wrapper = mountField();

            await enter(wrapper, name + '@gmial.com');
            await enter(wrapper, name + '@gmail.com');
            expect(wrapper.text()).not.toContain('Did you mean');

            await enter(wrapper, name + '@gmial.com');
            await enter(wrapper, '');
            expect(wrapper.text()).not.toContain('Did you mean');
        });

        it('can be turned off', async () => {
            const wrapper = mountField({ checkEmailOnBlur: false });

            await enter(wrapper, name + '@gmial.com');

            expect(wrapper.text()).not.toContain('Did you mean');
        });
    });
});
