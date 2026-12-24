import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import MenuLink from '@/admin/menu/link.vue';
import { adminGlobals } from '@tests/helpers/components_dom';

describe('MenuLink', () => {
    const mountLink = (props = {}) => mount(MenuLink, {
        props: { label: 'Users', icon: 'gear', ...props },
        global: adminGlobals,
    });
    const icons = (wrapper) => wrapper.findAll('use').map((use) => use.attributes('href').split('#')[1]);

    it('shows the label & icon', () => {
        const wrapper = mountLink();

        expect(wrapper.text()).toBe('Users');
        expect(icons(wrapper)).toEqual([ 'gear' ]);
    });

    it('shows an arrow when it opens a subnav', () => {
        expect(icons(mountLink({ hasSubnav: true }))).toEqual([ 'gear', 'gt' ]);
    });
});
