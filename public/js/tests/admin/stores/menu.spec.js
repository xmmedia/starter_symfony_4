import { beforeEach, describe, expect, it, vi } from 'vitest';
import { setActivePinia } from 'pinia';
import { createTestingPinia } from '@pinia/testing';
import { faker } from '@faker-js/faker';
import { useMenuStore } from '@/admin/stores/menu';

describe('menu store', () => {
    let store;

    beforeEach(() => {
        document.body.className = '';
        setActivePinia(createTestingPinia({ stubActions: false, createSpy: vi.fn }));
        store = useMenuStore();
    });

    it('opens the mobile menu', () => {
        store.openMobileMenu();

        expect(store.mobileMenuIsOpen).toBe(true);
        expect(document.body.classList.contains(store.bodyClasses.mobileOpen)).toBe(true);
    });

    it('opens & closes a sub nav', () => {
        const id = faker.string.alphanumeric(10);

        store.subNavOpened(id);

        expect(store.subNavOpen).toBe(id);
        expect(document.body.classList.contains(store.bodyClasses.sideBarOpen)).toBe(true);

        store.subNavClosed();

        expect(store.subNavOpen).toBeNull();
        expect(document.body.classList.contains(store.bodyClasses.sideBarOpen)).toBe(false);
    });

    it('closes everything when the mobile menu is closed', () => {
        store.openMobileMenu();
        store.subNavOpened(faker.string.alphanumeric(10));

        store.closeMobileMenu();

        expect(store.mobileMenuIsOpen).toBe(false);
        expect(store.subNavOpen).toBeNull();
        expect(document.body.className).toBe('');
    });
});
