import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import vFocus from '@/common/v_focus';

const mountInput = (value) => mount({
    template: '<input v-focus="value">',
    directives: { focus: vFocus },
    data: () => ({ value }),
}, { attachTo: document.body });

describe('v-focus', () => {
    it('focuses the element & marks it autofocus, so a modal it\'s in focuses it', () => {
        const wrapper = mountInput(true);

        expect(document.activeElement).toBe(wrapper.element);
        expect(wrapper.element.autofocus).toBe(true);
    });

    it('does nothing when false', () => {
        const wrapper = mountInput(false);

        expect(document.activeElement).not.toBe(wrapper.element);
        expect(wrapper.element.autofocus).toBe(false);
    });
});
