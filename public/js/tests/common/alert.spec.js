import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import { faker } from '@faker-js/faker';
import Alert from '@/common/alert.vue';

describe('Alert', () => {
    it.each([
        [ 'success', 'status' ],
        [ 'info', 'status' ],
        [ 'warning', 'alert' ],
        [ 'danger', 'alert' ],
    ])('a %s alert has the %s role', (type, role) => {
        const wrapper = mount(Alert, { props: { type } });

        expect(wrapper.classes()).toContain(`alert-${type}`);
        expect(wrapper.attributes('role')).toBe(role);
    });

    it('shows the message & action', () => {
        const message = faker.lorem.sentence();
        const wrapper = mount(Alert, {
            props: { type: 'info' },
            slots: {
                default: message,
                action: '<a href="/retry">Retry</a>',
            },
        });

        expect(wrapper.text()).toContain(message);
        expect(wrapper.get('a').text()).toBe('Retry');
    });

    it('puts the action below the message', () => {
        const wrapper = mount(Alert, { props: { type: 'info', actionBelow: true } });

        expect(wrapper.get('.alert > div').classes()).toContain('basis-full');
    });

    it('keeps the action beside the message by default', () => {
        const wrapper = mount(Alert, { props: { type: 'info' } });

        expect(wrapper.get('.alert > div').classes()).not.toContain('basis-full');
    });
});
