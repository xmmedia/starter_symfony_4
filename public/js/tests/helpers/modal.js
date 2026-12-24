import { flushPromises, mount } from '@vue/test-utils';
import { getActivePinia } from 'pinia';
import AdminDelete from '@/admin/admin_delete/index.vue';
import FormError from '@/common/form_error.vue';
import { adminGlobals } from './components_dom';

/**
 * Mounts a modal attached to the document, with the admin's global components & the active Pinia store (set up in the
 * spec's beforeEach), if there is one, & waits for it to open. Plugins in options.global are added to the store, not in
 * place of it.
 */
export const mountModal = async (component, options = {}) => {
    const { plugins = [], ...global } = options.global ?? {};
    const wrapper = mount(component, {
        ...options,
        attachTo: document.body,
        global: {
            components: { ...adminGlobals.components, AdminDelete, FormError },
            ...global,
            plugins: [ getActivePinia(), ...plugins ].filter(Boolean),
        },
    });
    // it opens & focuses on the tick after it's mounted
    await flushPromises();

    return wrapper;
};
