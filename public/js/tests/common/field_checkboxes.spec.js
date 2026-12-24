import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import { fieldByLabel, hasLabel } from '@tests/helpers/wrapper';
import FieldCheckboxes from '@/common/field_checkboxes.vue';

const values = [ { value: 1, label: 'One' }, { value: 2, label: 'Two' } ];

describe('FieldCheckboxes', () => {
    const mountField = (props = {}) => {
        const wrapper = mount(FieldCheckboxes, {
            props: {
                values,
                'onUpdate:modelValue': (modelValue) => wrapper.setProps({ modelValue }),
                ...props,
            },
            slots: { default: 'Numbers' },
        });

        return wrapper;
    };

    it.each([
        [ 'not passed', {} ],
        [ 'null', { modelValue: null } ],
        [ 'empty', { modelValue: [] } ],
    ])('adds & removes values when the model is %s', async (label, props) => {
        const wrapper = mountField(props);

        await fieldByLabel(wrapper, 'One').setValue(true);
        await fieldByLabel(wrapper, 'Two').setValue(true);
        expect(wrapper.props('modelValue')).toEqual([ 1, 2 ]);

        await fieldByLabel(wrapper, 'One').setValue(false);
        expect(wrapper.props('modelValue')).toEqual([ 2 ]);
    });

    it('emits a new array rather than changing the one it was given', async () => {
        const modelValue = [ 1 ];
        const wrapper = mountField({ modelValue });

        await fieldByLabel(wrapper, 'Two').setValue(true);

        expect(modelValue).toEqual([ 1 ]);
        expect(wrapper.emitted('update:modelValue')).toEqual([ [ [ 1, 2 ] ] ]);
    });

    it('checks the values in the model', () => {
        const wrapper = mountField({ modelValue: [ 2 ] });

        expect(fieldByLabel(wrapper, 'One').element.checked).toBe(false);
        expect(fieldByLabel(wrapper, 'Two').element.checked).toBe(true);
    });

    it('accepts the values as an object', async () => {
        const wrapper = mountField({ values: { ONE: 'One', TWO: 'Two' } });

        expect(hasLabel(wrapper, 'Two')).toBe(true);
        await fieldByLabel(wrapper, 'One').setValue(true);

        expect(wrapper.props('modelValue')).toEqual([ 'ONE' ]);
    });
});
