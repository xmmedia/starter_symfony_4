import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import Modal from '@/common/modal.vue';
import { restoreDomStubs, stubDom } from '@tests/helpers/components_dom';
import { mountModal } from '@tests/helpers/modal';

const openModal = () => mountModal(Modal, {
    slots: { default: '<button type="button" class="button">Save</button>' },
});

describe('Modal', () => {
    beforeAll(stubDom);
    afterAll(restoreDomStubs);

    beforeEach(() => {
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('sends closed once when closed with the ×', async () => {
        const wrapper = await openModal();

        await wrapper.get('.modal-close-button').trigger('click');

        expect(wrapper.get('dialog').attributes()).not.toHaveProperty('open');
        expect(wrapper.emitted('before-close')).toHaveLength(1);
        expect(wrapper.emitted('closed')).toBeUndefined();

        vi.advanceTimersByTime(1000);

        expect(wrapper.emitted('closed')).toHaveLength(1);
    });

    it('sends closed once when the dialog closes itself (eg Escape)', async () => {
        const wrapper = await openModal();

        wrapper.get('dialog').element.close();
        vi.advanceTimersByTime(1000);

        expect(wrapper.emitted('closed')).toHaveLength(1);
    });

    it('sends closed again when it\'s opened & closed again', async () => {
        const wrapper = await openModal();

        await wrapper.get('.modal-close-button').trigger('click');
        vi.advanceTimersByTime(1000);
        wrapper.vm.open();
        await wrapper.get('.modal-close-button').trigger('click');
        vi.advanceTimersByTime(1000);

        expect(wrapper.emitted('closed')).toHaveLength(2);
    });
});
