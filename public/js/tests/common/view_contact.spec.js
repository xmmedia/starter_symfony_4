import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import { faker } from '@faker-js/faker';
import Copy from '@/common/copy.vue';
import ViewAddress from '@/common/view_address.vue';
import ViewEmail from '@/common/view_email.vue';
import ViewPhone from '@/common/view_phone.vue';
import { adminGlobals } from '@tests/helpers/components_dom';

describe('ViewAddress', () => {
    const address = {
        line1: '123 Main St',
        line2: null,
        city: 'Edmonton',
        province: { name: 'Alberta', abbreviation: 'AB' },
        postalCode: 'T5J 0N3',
        country: { name: 'Canada', abbreviation: 'CA' },
    };
    const mountAddress = (overrides = {}) => mount(ViewAddress, {
        props: { address: { ...address, ...overrides } },
        global: adminGlobals,
    });
    const lines = (wrapper) => wrapper.findAll('address > div').map((line) => line.text().replace(/\s+/g, ' '));

    it('shows the address', () => {
        const wrapper = mountAddress();

        expect(lines(wrapper)).toEqual([ '123 Main St', 'Edmonton, AB T5J 0N3' ]);
        // so the postal code isn't split over 2 lines
        expect(wrapper.text()).toContain('T5J\u00A00N3');
    });

    it('shows line 2 when there is one', () => {
        expect(lines(mountAddress({ line2: 'Suite 5' }))).toEqual([ '123 Main St', 'Suite 5', 'Edmonton, AB T5J 0N3' ]);
    });

    it('copies the address, with the country', () => {
        expect(mountAddress().getComponent(Copy).props('text')).toBe('123 Main St\nEdmonton, AB  T5J 0N3\nCanada');
        expect(mountAddress({ line2: 'Suite 5' }).getComponent(Copy).props('text'))
            .toBe('123 Main St\nSuite 5\nEdmonton, AB  T5J 0N3\nCanada');
    });
});

describe('ViewEmail', () => {
    it('links to the email', () => {
        const email = faker.internet.email();
        const wrapper = mount(ViewEmail, { props: { email } });

        expect(wrapper.text()).toBe(email);
        expect(wrapper.attributes('href')).toBe('mailto:' + email);
    });
});

describe('ViewPhone', () => {
    it.each([
        [ 'a number', null, '(780) 492-8000', 'tel:+17804928000' ],
        [ 'an extension', '23', '(780) 492-8000 ext. 23', 'tel:+17804928000;ext=23' ],
    ])('links to %s', (label, extension, text, href) => {
        const wrapper = mount(ViewPhone, { props: { phoneNumber: { phoneNumber: '+17804928000', extension } } });

        expect(wrapper.text()).toBe(text);
        expect(wrapper.attributes('href')).toBe(href);
    });
});
