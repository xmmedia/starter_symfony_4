import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import ActionMenu from '@/common/action_menu.vue';
import { adminGlobals, restoreDomStubs, stubDom } from '@tests/helpers/components_dom';

const items = `
    <a href="/edit">Edit</a>
    <button type="button" disabled>Archive</button>
    <button type="button" data-keep-open>Send</button>
    <button type="button">Delete</button>
`;

const mountMenu = (options = {}) => mount(ActionMenu, {
    slots: { default: items },
    attachTo: document.body,
    global: adminGlobals,
    ...options,
});

const menuOf = (wrapper) => wrapper.get('.action_menu-menu');
const isOpen = (wrapper) => menuOf(wrapper).attributes('data-popover-open') !== undefined;
const item = (wrapper, text) => wrapper.findAll('a, button').find((el) => text === el.text());

const openBy = async (wrapper, kind) => {
    const button = wrapper.get('.action_menu-button');
    if ('pointer' === kind) {
        await button.trigger('pointerdown');
    } else {
        await button.trigger('keydown', { key: 'Enter' });
    }
    // jsdom treats a popover it hasn't opened itself as hidden, so nothing in it could be focused
    menuOf(wrapper).element.removeAttribute('popover');
    // the browser opens it through popovertarget
    menuOf(wrapper).element.showPopover();
};

describe('ActionMenu', () => {
    beforeAll(stubDom);
    afterAll(restoreDomStubs);

    it('links the button to the menu & labels it', () => {
        const wrapper = mountMenu();
        const button = wrapper.get('.action_menu-button');

        expect(button.attributes('popovertarget')).toBe(menuOf(wrapper).attributes('id'));
        expect(menuOf(wrapper).attributes()).toHaveProperty('popover');
        expect(button.attributes('aria-label')).toBe('More actions');
        expect(button.attributes('title')).toBe('More actions');
    });

    it('uses the label given', () => {
        const wrapper = mountMenu({ props: { label: 'User actions' } });

        expect(wrapper.get('.action_menu-button').attributes('aria-label')).toBe('User actions');
    });

    it('focuses the first item when opened with the keyboard', async () => {
        const wrapper = mountMenu();

        await openBy(wrapper, 'keyboard');

        expect(document.activeElement).toBe(item(wrapper, 'Edit').element);
    });

    it('focuses the menu when opened with a pointer', async () => {
        const wrapper = mountMenu();

        await openBy(wrapper, 'pointer');

        expect(document.activeElement).toBe(menuOf(wrapper).element);
    });

    it('moves through the enabled items with the arrow keys, wrapping around', async () => {
        const wrapper = mountMenu();
        await openBy(wrapper, 'keyboard');

        await menuOf(wrapper).trigger('keydown', { key: 'ArrowDown' });
        expect(document.activeElement).toBe(item(wrapper, 'Send').element);

        await menuOf(wrapper).trigger('keydown', { key: 'ArrowDown' });
        await menuOf(wrapper).trigger('keydown', { key: 'ArrowDown' });
        expect(document.activeElement).toBe(item(wrapper, 'Edit').element);

        await menuOf(wrapper).trigger('keydown', { key: 'ArrowUp' });
        expect(document.activeElement).toBe(item(wrapper, 'Delete').element);
    });

    it('starts from the last item on up when the menu has focus', async () => {
        const wrapper = mountMenu();
        await openBy(wrapper, 'pointer');

        await menuOf(wrapper).trigger('keydown', { key: 'ArrowUp' });

        expect(document.activeElement).toBe(item(wrapper, 'Delete').element);
    });

    it('closes when an item is clicked', async () => {
        const wrapper = mountMenu();
        await openBy(wrapper, 'pointer');

        await item(wrapper, 'Delete').trigger('click');

        expect(isOpen(wrapper)).toBe(false);
    });

    it('stays open for an item with data-keep-open', async () => {
        const wrapper = mountMenu();
        await openBy(wrapper, 'pointer');

        await item(wrapper, 'Send').trigger('click');

        expect(isOpen(wrapper)).toBe(true);
    });

    it('stays open when clicking the menu outside an item', async () => {
        const wrapper = mountMenu();
        await openBy(wrapper, 'pointer');

        await menuOf(wrapper).trigger('click');

        expect(isOpen(wrapper)).toBe(true);
    });
});
