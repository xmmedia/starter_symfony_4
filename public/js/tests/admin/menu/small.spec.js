import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createPinia } from 'pinia';
import { flushPromises, mount } from '@vue/test-utils';
import MenuSmall from '@/admin/menu/small.vue';
import { useMenuStore } from '@/admin/stores/menu';

describe('MenuSmall', () => {
    let menuStore;
    let wrapper;

    const toggle = () => wrapper.get('button').trigger('click');

    beforeEach(async () => {
        const pinia = createPinia();
        menuStore = useMenuStore(pinia);
        wrapper = mount(MenuSmall, { attachTo: document.body, global: { plugins: [ pinia ] } });
        // it listens for the window being resized from the next tick
        await flushPromises();
    });

    afterEach(() => {
        menuStore.closeAllMenus();
    });

    it('opens & closes the mobile menu', async () => {
        await toggle();
        expect(menuStore.mobileMenuIsOpen).toBe(true);

        await toggle();
        expect(menuStore.mobileMenuIsOpen).toBe(false);
    });

    it('closes the menu on a click on the page', async () => {
        await toggle();

        document.body.click();

        expect(menuStore.mobileMenuIsOpen).toBe(false);
    });

    it('closes the menu when the window\'s resized', async () => {
        await toggle();

        window.dispatchEvent(new Event('resize'));

        expect(menuStore.mobileMenuIsOpen).toBe(false);
    });
});
