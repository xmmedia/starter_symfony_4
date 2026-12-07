import { describe, expect, it, vi } from 'vitest';
import { h } from 'vue';
import { RouterView } from 'vue-router';
import { mount } from '@vue/test-utils';
import FormButton from '@/common/form_button.vue';
import { createTestRouter, routeGlobals } from '@tests/helpers/router';

const mountButton = async (props = {}) => {
    const router = await createTestRouter([ 'edit', 'list' ]);
    const wrapper = mount(FormButton, {
        props,
        global: routeGlobals(router),
    });

    return { router, wrapper };
};

// the leave guard only runs for a component rendered by a route
const mountInRoute = async (props) => {
    const router = await createTestRouter([ 'edit', 'list' ]);
    router.addRoute({ name: 'edit', path: '/edit', component: { render: () => h(FormButton, props) } });
    await router.replace({ name: 'edit', force: true });

    mount(RouterView, { global: { plugins: [ router ] } });

    return router;
};

// the first is the main button, the second is in the button bar shown while edited
const mainButton = (wrapper) => wrapper.findAll('button')[0];

describe('FormButton', () => {
    it('shows the save button & cancel link', async () => {
        const { wrapper } = await mountButton({ cancelTo: { name: 'list' } });

        expect(mainButton(wrapper).text()).toBe('Save');
        expect(mainButton(wrapper).attributes('disabled')).toBeUndefined();
        expect(wrapper.get('a').attributes('href')).toBe('/list');
    });

    it('disables the button & hides cancel while saving', async () => {
        const { wrapper } = await mountButton({ cancelTo: { name: 'list' }, status: 'saving' });

        expect(mainButton(wrapper).attributes('disabled')).toBeDefined();
        expect(wrapper.find('a').exists()).toBe(false);
        expect(wrapper.text()).toContain('Saving…');
    });

    it('shows saved', async () => {
        const { wrapper } = await mountButton({ saved: true });

        expect(mainButton(wrapper).attributes('disabled')).toBeDefined();
        expect(wrapper.text()).toContain('Saved');
    });

    it('shows the button bar when edited', async () => {
        const { wrapper } = await mountButton();

        expect(wrapper.find('.form-button_bar').exists()).toBe(false);

        await wrapper.setProps({ edited: true });

        expect(wrapper.find('.form-button_bar').exists()).toBe(true);
    });

    it('confirms leaving with unsaved changes', async () => {
        const router = await mountInRoute({ edited: true });
        const confirm = vi.fn().mockReturnValue(false);
        vi.stubGlobal('confirm', confirm);

        await router.push({ name: 'list' });

        expect(confirm).toHaveBeenCalledOnce();
        expect(router.currentRoute.value.name).toBe('edit');
    });

    it('leaves without confirming once saved', async () => {
        const router = await mountInRoute({ edited: true, saved: true });
        const confirm = vi.fn();
        vi.stubGlobal('confirm', confirm);

        await router.push({ name: 'list' });

        expect(confirm).not.toHaveBeenCalled();
        expect(router.currentRoute.value.name).toBe('list');
    });
});
