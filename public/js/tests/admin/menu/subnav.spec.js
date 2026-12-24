import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestingPinia } from '@pinia/testing';
import { mount } from '@vue/test-utils';
import { createTestRouter } from '@tests/helpers/router';
import { useMenuStore } from '@/admin/stores/menu';
import MenuSubnav from '@/admin/menu/subnav.vue';

describe('MenuSubnav', () => {
    let router;
    let pinia;
    let store;

    const mountSubnav = () => mount(MenuSubnav, {
        props: { label: 'Admin', icon: 'gear', items: { Users: 'admin-user' } },
        global: { plugins: [ router, pinia ], stubs: { AdminIcon: true } },
        attachTo: document.body,
    });
    const toggle = (wrapper) => wrapper.get('button').trigger('click');
    const clickInside = (wrapper) => wrapper.get('.sidebar_nav-submenu_header').trigger('click');
    const isOpen = (wrapper) => wrapper.find('.sidebar_nav-submenu-wrap-open').exists();

    beforeEach(async () => {
        router = await createTestRouter([ 'home', 'admin-user' ]);
        pinia = createTestingPinia({ stubActions: false, createSpy: vi.fn });
        store = useMenuStore();
    });

    afterEach(() => {
        document.body.className = '';
    });

    it('opens & closes with its button', async () => {
        const wrapper = mountSubnav();

        await toggle(wrapper);
        expect(isOpen(wrapper)).toBe(true);
        expect(store.subNavOpen).not.toBeNull();

        await toggle(wrapper);
        expect(isOpen(wrapper)).toBe(false);
        expect(store.subNavOpen).toBeNull();
    });

    it('closes when clicking outside it, but not inside', async () => {
        const wrapper = mountSubnav();
        await toggle(wrapper);

        await clickInside(wrapper);
        expect(isOpen(wrapper)).toBe(true);

        document.body.click();
        await wrapper.vm.$nextTick();
        expect(isOpen(wrapper)).toBe(false);
    });

    it('closes when one of its links is clicked', async () => {
        const wrapper = mountSubnav();
        await toggle(wrapper);

        await wrapper.get('a').trigger('click');

        expect(isOpen(wrapper)).toBe(false);
        expect(store.subNavOpen).toBeNull();
    });

    it('closes with the mobile menu', async () => {
        const wrapper = mountSubnav();
        store.openMobileMenu();
        await toggle(wrapper);

        store.closeMobileMenu();
        await wrapper.vm.$nextTick();

        expect(isOpen(wrapper)).toBe(false);
    });

    it('closes when another is opened', async () => {
        const first = mountSubnav();
        const second = mountSubnav();

        await toggle(first);
        await toggle(second);

        expect(isOpen(first)).toBe(false);
        expect(isOpen(second)).toBe(true);
    });

    it('doesn\'t close another after it\'s been closed', async () => {
        const first = mountSubnav();
        const second = mountSubnav();
        await toggle(first);
        await toggle(first);
        await toggle(second);

        await clickInside(second);

        expect(isOpen(second)).toBe(true);
    });

    it('only listens for clicks while it\'s open', async () => {
        const wrapper = mountSubnav();
        await toggle(wrapper);
        await toggle(wrapper);
        await toggle(wrapper);
        await toggle(wrapper);
        store.subNavClosed.mockClear();

        document.body.click();

        expect(store.subNavClosed).not.toHaveBeenCalled();
    });

    it('stops listening for clicks when it\'s unmounted while open', async () => {
        const wrapper = mountSubnav();
        await toggle(wrapper);
        const removeListener = vi.spyOn(document.documentElement, 'removeEventListener');

        wrapper.unmount();

        expect(removeListener).toHaveBeenCalledWith('click', expect.any(Function));
    });
});
