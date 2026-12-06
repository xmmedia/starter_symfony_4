import { describe, expect, it } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { faker } from '@faker-js/faker';
import { format } from 'date-fns';
import FieldDate from '@/common/field_date.vue';

const ymd = (date) => format(date, 'yyyy-MM-dd');

// the flatpickr instance it attaches to the input
const picker = (wrapper) => wrapper.get('input').element._flatpickr;

describe('FieldDate', () => {
    it('links the label to the input', () => {
        const wrapper = mount(FieldDate, {
            slots: { default: 'Start date' },
        });

        const id = wrapper.get('input').attributes('id');

        expect(id).toBeTruthy();
        expect(wrapper.get('label').attributes('for')).toBe(id);
        expect(wrapper.get('label').text()).toBe('Start date');
    });

    it('marks itself as opening on focus', () => {
        const wrapper = mount(FieldDate);

        expect(wrapper.get('.field-wrap').attributes()).toHaveProperty('data-opens-on-focus');
    });

    it('shows the date', () => {
        const date = ymd(faker.date.future());
        const wrapper = mount(FieldDate, { props: { modelValue: date } });

        expect(wrapper.get('input').element.value).toBe(date);
    });

    it('updates the model with a Y-m-d date', async () => {
        const date = faker.date.future();
        const wrapper = mount(FieldDate, {
            props: {
                modelValue: null,
                'onUpdate:modelValue': (modelValue) => wrapper.setProps({ modelValue }),
            },
        });

        picker(wrapper).setDate(date, true);
        // the date picker emits after the next tick
        await flushPromises();

        expect(wrapper.props('modelValue')).toBe(ymd(date));
    });

    it('draws the calendar beside the input in a modal', () => {
        expect(picker(mount(FieldDate)).config.static).toBe(false);
        expect(picker(mount(FieldDate, { props: { inModal: true } })).config.static).toBe(true);
    });

    it('merges the config', () => {
        const wrapper = mount(FieldDate, {
            props: { config: { dateFormat: 'd/m/Y', weekNumbers: true } },
        });

        expect(picker(wrapper).config.dateFormat).toBe('d/m/Y');
        expect(picker(wrapper).config.weekNumbers).toBe(true);
    });

    it('disables the input', () => {
        const wrapper = mount(FieldDate, { props: { disabled: true } });

        expect(wrapper.get('input').attributes('disabled')).toBeDefined();
    });

    it('shows the validation error & help', () => {
        const wrapper = mount(FieldDate, {
            props: { v: { $error: true, $invalid: true, required: { $invalid: true } } },
            slots: { help: 'The first day.' },
        });

        expect(wrapper.get('[role="alert"]').text()).toBe('Required');
        expect(wrapper.get('.field-help').text()).toBe('The first day.');
    });
});
