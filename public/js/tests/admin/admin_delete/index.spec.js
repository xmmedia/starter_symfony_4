import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import AdminDelete from '@/admin/admin_delete/index.vue';
import { adminGlobals, restoreDomStubs, stubDom } from '@tests/helpers/components_dom';
import { confirmButtons, normalizedText } from '@tests/helpers/wrapper';

describe('AdminDelete', () => {
    const mountDelete = (options = {}) => mount(AdminDelete, {
        attachTo: document.body,
        global: adminGlobals,
        ...options,
        props: { recordDesc: 'user', ...options.props },
    });
    const open = async (wrapper) => {
        await wrapper.get('button').trigger('click');
        await flushPromises();
    };
    const isOpen = (wrapper) => wrapper.find('dialog').exists();

    beforeAll(stubDom);
    afterAll(restoreDomStubs);

    beforeEach(() => {
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('asks before deleting, with Cancel focused', async () => {
        const wrapper = mountDelete();
        expect(wrapper.text()).toBe('Delete');
        expect(isOpen(wrapper)).toBe(false);

        await open(wrapper);

        expect(normalizedText(wrapper.get('dialog'))).toContain(
            'Are you sure you want to delete this user? This cannot be undone.',
        );
        expect(document.activeElement).toBe(confirmButtons(wrapper).cancel.element);
        expect(wrapper.emitted('delete')).toBeUndefined();
    });

    it('shows it\'s deleting, then emits delete', async () => {
        const wrapper = mountDelete();
        await open(wrapper);

        await confirmButtons(wrapper).confirm.trigger('click');

        expect(wrapper.get('dialog').text()).toContain('Deleting user…');
        expect(wrapper.emitted('delete')).toBeUndefined();

        await vi.advanceTimersByTimeAsync(1000);

        expect(wrapper.emitted('delete')).toHaveLength(1);
    });

    it('closes without deleting on Cancel & focuses the button that opened it', async () => {
        const wrapper = mountDelete();
        await open(wrapper);

        await confirmButtons(wrapper).cancel.trigger('click');
        await vi.advanceTimersByTimeAsync(1000);

        expect(isOpen(wrapper)).toBe(false);
        expect(document.activeElement).toBe(wrapper.get('button').element);
        expect(wrapper.emitted('delete')).toBeUndefined();
    });

    it('closes when the window\'s resized', async () => {
        const wrapper = mountDelete();
        await open(wrapper);

        window.dispatchEvent(new Event('resize'));
        await flushPromises();

        expect(isOpen(wrapper)).toBe(false);
    });

    it('can\'t be opened when disabled', async () => {
        const wrapper = mountDelete({ props: { disabled: true } });

        expect(wrapper.get('button').attributes()).toHaveProperty('disabled');
    });

    it('can disable the confirm button, saying why', async () => {
        const wrapper = mountDelete({ props: { confirmDisabled: true }, slots: { additional: 'They have orders.' } });
        await open(wrapper);

        expect(wrapper.get('dialog').text()).toContain('They have orders.');
        expect(confirmButtons(wrapper).confirm.attributes()).toHaveProperty('disabled');
        expect(confirmButtons(wrapper).cancel.attributes()).not.toHaveProperty('disabled');
    });

    it('uses the slots given', async () => {
        const wrapper = mountDelete({
            slots: {
                button: '<template #button="{ open }"><button type="button" @click="open">Remove</button></template>',
                default: 'Remove them?',
                'button-text': 'Remove them',
                'cancel-text': 'Keep them',
            },
        });
        expect(wrapper.text()).toBe('Remove');

        await open(wrapper);

        expect(wrapper.get('dialog').text()).toContain('Remove them?');
        expect(confirmButtons(wrapper).confirm.text()).toBe('Remove them');
        expect(confirmButtons(wrapper).cancel.text()).toBe('Keep them');
    });
});
