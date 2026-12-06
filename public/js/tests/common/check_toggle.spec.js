import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { faker } from '@faker-js/faker';
import CheckToggle from '@/common/check_toggle.vue';
import { adminGlobals, restoreDomStubs, stubDom } from '../helpers/components_dom';

const mountToggle = (props = {}, options = {}) => mount(CheckToggle, {
    props: {
        checked: false,
        label: 'Activate ' + faker.internet.domainName(),
        save: vi.fn().mockResolvedValue(undefined),
        ...props,
    },
    attachTo: document.body,
    global: adminGlobals,
    ...options,
});

const toggleButton = (wrapper) => wrapper.findAll('button')[0];

// the ConfirmModal's buttons, after the ×
const modalButtons = (wrapper) => {
    const [ , confirm, cancel ] = wrapper.findAll('dialog button');

    return { confirm, cancel };
};

describe('CheckToggle', () => {
    beforeAll(stubDom);
    afterAll(restoreDomStubs);

    let consoleError;

    beforeEach(() => {
        consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
        vi.stubGlobal('alert', vi.fn());
    });

    it('shows the label, & the icon checked or not', async () => {
        const label = 'Deactivate ' + faker.internet.domainName();
        const wrapper = mountToggle({ checked: true, label });

        expect(toggleButton(wrapper).attributes('aria-label')).toBe(label);
        expect(toggleButton(wrapper).attributes('title')).toBe(label);
        expect(wrapper.get('svg').classes()).toContain('text-green-600');

        await wrapper.setProps({ checked: false });

        expect(wrapper.get('svg').classes()).toContain('text-gray-400');
    });

    it('shows the text for its value', async () => {
        const wrapper = mountToggle({ checkedText: 'Active', uncheckedText: 'Inactive' });

        expect(toggleButton(wrapper).text()).toBe('Inactive');

        await wrapper.setProps({ checked: true });

        expect(toggleButton(wrapper).text()).toBe('Active');
    });

    it('shows only the icon without text', () => {
        const wrapper = mountToggle();

        expect(wrapper.find('button span').exists()).toBe(false);
    });

    it('puts attributes on the button', () => {
        const wrapper = mountToggle({}, { attrs: { class: 'list-toggle' } });

        expect(toggleButton(wrapper).classes()).toContain('list-toggle');
    });

    it('saves the new value & updates the model', async () => {
        const save = vi.fn().mockResolvedValue(undefined);
        const wrapper = mountToggle({ save });

        await toggleButton(wrapper).trigger('click');
        await flushPromises();

        expect(save).toHaveBeenCalledWith(true);
        expect(wrapper.emitted('update:checked')).toEqual([ [ true ] ]);
    });

    it('is disabled & shows saving while it saves', async () => {
        let finish;
        const save = vi.fn(() => new Promise((resolve) => {
            finish = resolve;
        }));
        const wrapper = mountToggle({ save, checkedText: 'Active', uncheckedText: 'Inactive' });

        await toggleButton(wrapper).trigger('click');

        expect(toggleButton(wrapper).attributes()).toHaveProperty('disabled');
        expect(toggleButton(wrapper).attributes('aria-busy')).toBe('true');
        expect(toggleButton(wrapper).text()).toBe('Saving…');

        finish();
        await flushPromises();

        expect(toggleButton(wrapper).attributes()).not.toHaveProperty('disabled');
    });

    it('keeps the value & shows the error when saving fails', async () => {
        const error = new Error(faker.lorem.sentence());
        const wrapper = mountToggle({ save: vi.fn().mockRejectedValue(error) });

        await toggleButton(wrapper).trigger('click');
        await flushPromises();

        expect(wrapper.emitted('update:checked')).toBeUndefined();
        expect(alert).toHaveBeenCalledWith('There was a problem saving the change. Please try again later.');
        expect(consoleError).toHaveBeenCalledWith(error);
    });

    it('builds the error message from what save threw', async () => {
        const error = new Error(faker.lorem.sentence());
        const wrapper = mountToggle({
            save: vi.fn().mockRejectedValue(error),
            errorMessage: (e) => 'Failed: ' + e.message,
        });

        await toggleButton(wrapper).trigger('click');
        await flushPromises();

        expect(alert).toHaveBeenCalledWith('Failed: ' + error.message);
    });

    it('can\'t be changed with a disabled reason', async () => {
        const reason = faker.lorem.sentence();
        const save = vi.fn();
        const wrapper = mountToggle({ save, disabledReason: reason });

        expect(toggleButton(wrapper).attributes()).toHaveProperty('disabled');
        expect(toggleButton(wrapper).attributes('aria-label')).toBe(reason);
        expect(toggleButton(wrapper).attributes('title')).toBe(reason);

        await toggleButton(wrapper).trigger('click');

        expect(save).not.toHaveBeenCalled();
    });

    describe('with a confirmation', () => {
        it('asks before saving', async () => {
            const save = vi.fn().mockResolvedValue(undefined);
            const message = faker.lorem.sentence();
            const wrapper = mountToggle({ save, confirm: message });

            await toggleButton(wrapper).trigger('click');
            await flushPromises();

            expect(save).not.toHaveBeenCalled();
            expect(wrapper.get('dialog').text()).toContain(message);

            await modalButtons(wrapper).confirm.trigger('click');
            await flushPromises();

            expect(save).toHaveBeenCalledWith(true);
            expect(wrapper.emitted('update:checked')).toEqual([ [ true ] ]);
        });

        it('doesn\'t save when cancelled', async () => {
            const save = vi.fn();
            const wrapper = mountToggle({ save, confirm: faker.lorem.sentence() });

            await toggleButton(wrapper).trigger('click');
            await flushPromises();
            await modalButtons(wrapper).cancel.trigger('click');
            await flushPromises();

            expect(save).not.toHaveBeenCalled();
        });

        it('resolves the confirmation, button text & critical from the new value', async () => {
            const confirm = vi.fn((checked) => (checked ? null : 'Deactivate it?'));
            const confirmButtonText = vi.fn((checked) => (checked ? 'Activate' : 'Deactivate'));
            const critical = vi.fn((checked) => !checked);
            const wrapper = mountToggle({ checked: true, confirm, confirmButtonText, critical });

            await toggleButton(wrapper).trigger('click');
            await flushPromises();

            expect(confirm).toHaveBeenCalledWith(false);
            expect(wrapper.get('dialog').text()).toContain('Deactivate it?');
            expect(modalButtons(wrapper).confirm.text()).toBe('Deactivate');
            expect(modalButtons(wrapper).confirm.classes()).toContain('button-critical');
            expect(document.activeElement).toBe(modalButtons(wrapper).cancel.element);
        });

        it('skips the confirmation when it\'s null for the new value', async () => {
            const save = vi.fn().mockResolvedValue(undefined);
            const wrapper = mountToggle({ save, confirm: (checked) => (checked ? null : 'Deactivate it?') });

            await toggleButton(wrapper).trigger('click');
            await flushPromises();

            expect(wrapper.find('dialog').exists()).toBe(false);
            expect(save).toHaveBeenCalledWith(true);
        });

        it('uses the confirm slot, given the new value', async () => {
            const wrapper = mountToggle({ confirm: 'Sure?' }, {
                slots: { confirm: '<template #confirm="{ checked }">New value: {{ checked }}</template>' },
            });

            await toggleButton(wrapper).trigger('click');
            await flushPromises();

            expect(wrapper.get('dialog').text()).toContain('New value: true');
            expect(wrapper.get('dialog').text()).not.toContain('Sure?');
        });
    });
});
