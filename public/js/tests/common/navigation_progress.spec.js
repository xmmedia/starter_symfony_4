import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import { mount } from '@vue/test-utils';
import NavigationProgress from '@/common/navigation_progress.vue';
import { navigating } from '@/common/router_helpers';

vi.mock('@/common/apollo', () => ({
    apolloClient: { query: vi.fn() },
}));

// the root's a fragment: the bar & a comment
const bar = (wrapper) => wrapper.get('.navigation_progress');

// the watcher waits a tick before starting, & the class is rendered on the one after
const settle = async () => {
    for (let i = 0; i < 4; i++) {
        await nextTick();
    }
};

describe('NavigationProgress', () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });

    afterEach(() => {
        navigating.value = false;
        vi.useRealTimers();
    });

    it('is hidden to start & to screen readers', () => {
        const wrapper = mount(NavigationProgress);

        expect(bar(wrapper).classes()).toEqual([ 'navigation_progress' ]);
        expect(bar(wrapper).attributes('aria-hidden')).toBe('true');
    });

    it('loads while navigating, then finishes & hides', async () => {
        const wrapper = mount(NavigationProgress);

        navigating.value = true;
        await settle();

        expect(bar(wrapper).classes()).toContain('navigation_progress--loading');

        navigating.value = false;
        await settle();

        expect(bar(wrapper).classes()).toContain('navigation_progress--done');

        await vi.advanceTimersByTimeAsync(350);

        expect(bar(wrapper).classes()).toEqual([ 'navigation_progress' ]);
    });

    it('doesn\'t start when navigation finishes straight away', async () => {
        const wrapper = mount(NavigationProgress);

        navigating.value = true;
        await nextTick();
        navigating.value = false;
        await settle();

        expect(bar(wrapper).classes()).not.toContain('navigation_progress--loading');
    });

    it('starts again from empty while the last one fades out', async () => {
        const wrapper = mount(NavigationProgress);

        navigating.value = true;
        await settle();
        navigating.value = false;
        await settle();
        expect(bar(wrapper).classes()).toContain('navigation_progress--done');

        navigating.value = true;
        await settle();

        expect(bar(wrapper).classes()).toContain('navigation_progress--loading');
        expect(bar(wrapper).classes()).not.toContain('navigation_progress--done');
    });
});
