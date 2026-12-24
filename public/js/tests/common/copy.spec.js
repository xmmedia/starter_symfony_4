import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { faker } from '@faker-js/faker';
import Copy from '@/common/copy.vue';
import { adminGlobals } from '@tests/helpers/components_dom';

describe('Copy', () => {
    let writeText;

    const mountCopy = (text = faker.lorem.word()) => mount(Copy, {
        props: { text, title: 'Copy email address' },
        global: adminGlobals,
    });
    const click = async (wrapper) => {
        await wrapper.get('button').trigger('click');
        await vi.advanceTimersByTimeAsync(0);
    };
    const title = (wrapper) => wrapper.get('button').attributes('title');
    // what's read out by a screen reader
    const status = (wrapper) => wrapper.get('[role="status"]').text();

    beforeEach(() => {
        vi.useFakeTimers();
        writeText = vi.fn().mockResolvedValue();
        // jsdom doesn't have it
        Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    });

    afterEach(() => {
        delete navigator.clipboard;
        vi.useRealTimers();
    });

    it('copies the text & says so for 2 seconds', async () => {
        const text = faker.internet.email();
        const wrapper = mountCopy(text);
        expect(title(wrapper)).toBe('Copy email address');
        expect(status(wrapper)).toBe('');

        await click(wrapper);

        expect(writeText).toHaveBeenCalledWith(text);
        expect(title(wrapper)).toBe('Copied');
        expect(status(wrapper)).toBe('Copied');

        await vi.advanceTimersByTimeAsync(2000);

        expect(title(wrapper)).toBe('Copy email address');
        expect(status(wrapper)).toBe('');
    });

    it('says when it couldn\'t copy, & can be tried again', async () => {
        writeText.mockRejectedValueOnce(new DOMException('Not allowed', 'NotAllowedError'));
        const wrapper = mountCopy();

        await click(wrapper);
        expect(status(wrapper)).toBe('Couldn\'t copy');

        await click(wrapper);
        expect(status(wrapper)).toBe('Copied');
    });

    it('copies the text as it is now', async () => {
        const wrapper = mountCopy('before');
        await wrapper.setProps({ text: 'after' });

        await click(wrapper);

        expect(writeText).toHaveBeenCalledWith('after');
    });
});
