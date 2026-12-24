import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import { fieldByLabel } from '@tests/helpers/wrapper';
import FieldRadios from '@/common/field_radios.vue';

describe('FieldRadios', () => {
    const mountField = (props = {}) => mount(FieldRadios, {
        props: { values: { ONE: 'One', TWO: 'Two' }, ...props },
        slots: { default: 'Numbers' },
    });
    const wrapperClasses = (wrapper) => wrapper.get('fieldset > div').classes();

    it.each([
        [ 'an object', { ONE: 'One', TWO: 'Two' } ],
        [ 'an array', [ { value: 'ONE', label: 'One' }, { value: 'TWO', label: 'Two' } ] ],
    ])('updates the model, with the values as %s', async (label, values) => {
        const wrapper = mountField({ values, modelValue: 'ONE' });
        expect(fieldByLabel(wrapper, 'One').element.checked).toBe(true);

        await fieldByLabel(wrapper, 'Two').setValue(true);

        expect(wrapper.emitted('update:modelValue')).toEqual([ [ 'TWO' ] ]);
    });

    it.each([
        [ 'a row', {}, [ 'flex', 'flex-col', 'xs:flex-row', 'xs:flex-wrap' ] ],
        [ 'pills', { pills: true }, [ 'flex', 'gap-2', 'flex-wrap' ] ],
        [ 'a column', { row: false }, [] ],
    ])('adds the wrapper classes to its own for %s', (label, props, own) => {
        expect(wrapperClasses(mountField(props))).toEqual(own);
        expect(wrapperClasses(mountField({ ...props, inputWrapperClasses: 'mt-2 mb-4' })))
            .toEqual([ ...own, 'mt-2', 'mb-4' ]);
        expect(wrapperClasses(mountField({ ...props, inputWrapperClasses: [ 'mt-2', 'mb-4' ] })))
            .toEqual([ ...own, 'mt-2', 'mb-4' ]);
    });
});
