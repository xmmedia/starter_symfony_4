import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import FieldSelect from '@/common/field_select.vue';
import FieldSelectElement from '@/common/field_select_element.vue';
import { fieldByLabel } from '@tests/helpers/wrapper';

describe('FieldSelect', () => {
    const mountField = (props = {}, slots = {}) => {
        const wrapper = mount(FieldSelect, {
            props: {
                modelValue: null,
                values: { ONE: 'One', TWO: 'Two' },
                'onUpdate:modelValue': (modelValue) => wrapper.setProps({ modelValue }),
                ...props,
            },
            slots: { default: 'Number', ...slots },
        });

        return wrapper;
    };
    const options = (wrapper) => wrapper.findAll('option').map(({ element }) => [ element.value, element.text ]);

    it.each([
        [ 'an object', { ONE: 'One', TWO: 'Two' }, [ [ 'ONE', 'One' ], [ 'TWO', 'Two' ] ] ],
        [
            'an array of objects',
            [ { value: 'ONE', label: 'One' }, { value: 'TWO', label: 'Two' } ],
            [ [ 'ONE', 'One' ], [ 'TWO', 'Two' ] ],
        ],
        [ 'strings', [ 'One', 'Two' ], [ [ 'One', 'One' ], [ 'Two', 'Two' ] ] ],
        [ 'numbers', [ 1, 2 ], [ [ '1', '1' ], [ '2', '2' ] ] ],
    ])('has an option for each value, given as %s', (label, values, expected) => {
        expect(options(mountField({ values }))).toEqual([ [ '', '– Select one –' ], ...expected ]);
    });

    it('updates the model', async () => {
        const wrapper = mountField();

        await fieldByLabel(wrapper, 'Number').setValue('TWO');

        expect(wrapper.props('modelValue')).toBe('TWO');
        expect(fieldByLabel(wrapper, 'Number').element.value).toBe('TWO');
    });

    it('selects the model\'s value, or the default option without one', async () => {
        const wrapper = mountField({ modelValue: 'TWO' });
        expect(fieldByLabel(wrapper, 'Number').element.value).toBe('TWO');

        await wrapper.setProps({ modelValue: null });
        expect(fieldByLabel(wrapper, 'Number').element.value).toBe('');
    });

    it('can\'t go back to the default option, unless it\'s allowed', async () => {
        const wrapper = mountField();
        expect(wrapper.get('option').attributes()).toHaveProperty('disabled');

        await wrapper.setProps({ selectOneDisabled: false });
        expect(wrapper.get('option').attributes()).not.toHaveProperty('disabled');
    });

    it('can have its own default option, or none', () => {
        expect(options(mountField({}, { 'default-option': 'Any' }))[0]).toEqual([ '', 'Any' ]);
        expect(options(mountField({ hideDefaultOption: true }))).toEqual([ [ 'ONE', 'One' ], [ 'TWO', 'Two' ] ]);
    });

    it('shows the validation error & help', () => {
        const wrapper = mountField(
            { v: { $error: true, $invalid: true, required: { $invalid: true } } },
            { help: 'Pick your favourite.', required: 'A number is required.' },
        );

        expect(wrapper.get('[role="alert"]').text()).toBe('A number is required.');
        expect(wrapper.get('.field-help').text()).toBe('Pick your favourite.');
    });

    it('can be only the select', () => {
        const wrapper = mountField({ selectOnly: true, required: true, disabled: true });

        expect(wrapper.find('label').exists()).toBe(false);
        expect(wrapper.getComponent(FieldSelectElement).element.tagName).toBe('SELECT');
        expect(wrapper.get('select').attributes()).toMatchObject({ required: '', disabled: '' });
    });
});
