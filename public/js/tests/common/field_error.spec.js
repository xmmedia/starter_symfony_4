import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import FieldError from '@/common/field_error.vue';

// the shape of a Vuelidate field's validation state
const vuelidate = (validators, error = true) => ({
    $error: error,
    $invalid: Object.values(validators).some(({ $invalid }) => $invalid),
    ...validators,
});

describe('FieldError', () => {
    it('shows nothing without errors', () => {
        const wrapper = mount(FieldError, {
            props: { v: vuelidate({ required: { $invalid: false } }) },
        });

        expect(wrapper.find('ul').exists()).toBe(false);
    });

    it('shows nothing until the field is dirty', () => {
        const wrapper = mount(FieldError, {
            props: { v: vuelidate({ required: { $invalid: true } }, false) },
        });

        expect(wrapper.find('ul').exists()).toBe(false);
    });

    it('shows the first failing validator\'s message', () => {
        const wrapper = mount(FieldError, {
            props: {
                v: vuelidate({
                    required: { $invalid: false },
                    minLength: { $invalid: true, $params: { min: 3 } },
                    email: { $invalid: true },
                }),
            },
        });

        expect(wrapper.get('[role="alert"]').text()).toMatch(/^Must be at least 3\s+characters\.$/);
    });

    it('shows required first', () => {
        const wrapper = mount(FieldError, {
            props: {
                v: vuelidate({
                    required: { $invalid: true },
                    email: { $invalid: true },
                }),
            },
        });

        expect(wrapper.text()).toBe('Required');
    });

    it('uses a slot to override a message', () => {
        const wrapper = mount(FieldError, {
            props: { v: vuelidate({ email: { $invalid: true } }) },
            slots: { email: 'Enter an email address.' },
        });

        expect(wrapper.text()).toBe('Enter an email address.');
    });

    it('shows the default slot without a validator', () => {
        const wrapper = mount(FieldError, {
            slots: { default: 'Something went wrong.' },
        });

        expect(wrapper.text()).toBe('Something went wrong.');
    });
});
