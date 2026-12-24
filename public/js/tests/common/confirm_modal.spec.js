import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { faker } from '@faker-js/faker';
import ConfirmModal from '@/common/confirm_modal.vue';
import { restoreDomStubs, stubDom } from '@tests/helpers/components_dom';
import { mountModal } from '@tests/helpers/modal';

const buttons = (wrapper) => {
    const [ , confirm, cancel ] = wrapper.findAll('button');

    return { confirm, cancel };
};

describe('ConfirmModal', () => {
    beforeAll(stubDom);
    afterAll(restoreDomStubs);

    beforeEach(() => {
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('shows the message & buttons', async () => {
        const message = faker.lorem.sentence();
        const wrapper = await mountModal(ConfirmModal, { slots: { default: message } });

        expect(wrapper.get('dialog').attributes()).toHaveProperty('open');
        expect(wrapper.text()).toContain(message);
        expect(buttons(wrapper).confirm.text()).toBe('Confirm');
        expect(buttons(wrapper).cancel.text()).toBe('Cancel');
    });

    it('uses the button text given', async () => {
        const wrapper = await mountModal(ConfirmModal, { props: { confirmText: 'Delete', cancelText: 'Keep' } });

        expect(buttons(wrapper).confirm.text()).toBe('Delete');
        expect(buttons(wrapper).cancel.text()).toBe('Keep');
    });

    it('focuses the confirm button', async () => {
        const wrapper = await mountModal(ConfirmModal);

        expect(document.activeElement).toBe(buttons(wrapper).confirm.element);
        expect(buttons(wrapper).confirm.classes()).toEqual([ 'button' ]);
    });

    it('focuses Cancel & makes the confirm button red when critical', async () => {
        const wrapper = await mountModal(ConfirmModal, { props: { critical: true } });

        expect(document.activeElement).toBe(buttons(wrapper).cancel.element);
        expect(buttons(wrapper).confirm.classes()).toContain('button-critical');
    });

    it('can disable the confirm button, but not Cancel', async () => {
        const wrapper = await mountModal(ConfirmModal, { props: { confirmDisabled: true } });

        expect(buttons(wrapper).confirm.attributes()).toHaveProperty('disabled');
        expect(buttons(wrapper).cancel.attributes()).not.toHaveProperty('disabled');
    });

    it('stays open when confirmed until close() is called', async () => {
        const wrapper = await mountModal(ConfirmModal);

        await buttons(wrapper).confirm.trigger('click');

        expect(wrapper.emitted('confirm')).toHaveLength(1);
        expect(wrapper.get('dialog').attributes()).toHaveProperty('open');

        const [ close ] = wrapper.emitted('confirm')[0];
        close();
        await vi.advanceTimersByTimeAsync(1000);

        expect(wrapper.get('dialog').attributes()).not.toHaveProperty('open');
        expect(wrapper.emitted('closed')).toBeTruthy();
    });

    it('closes without confirming on Cancel', async () => {
        const wrapper = await mountModal(ConfirmModal);

        await buttons(wrapper).cancel.trigger('click');
        await vi.advanceTimersByTimeAsync(1000);

        expect(wrapper.emitted('confirm')).toBeUndefined();
        expect(wrapper.emitted('closed')).toBeTruthy();
    });

    it('shows a spinner in place of the buttons while working', async () => {
        const wrapper = await mountModal(ConfirmModal, {
            props: { working: true },
            slots: { working: 'Deleting…' },
        });

        expect(wrapper.find('.loading').exists()).toBe(true);
        expect(wrapper.text()).toContain('Deleting…');
        expect(wrapper.text()).not.toContain('Confirm');
    });
});
