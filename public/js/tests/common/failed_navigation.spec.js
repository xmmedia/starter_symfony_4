import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { faker } from '@faker-js/faker';
import FailedNavigation from '@/common/failed_navigation.vue';
import { failedNavigation, trackNavigation } from '@/common/router_helpers';
import { createTestRouter } from '@tests/helpers/router';
import { buttonByText } from '@tests/helpers/wrapper';

vi.mock('@/common/apollo', () => ({
    apolloClient: { query: vi.fn() },
}));

describe('FailedNavigation', () => {
    let error;
    let guard;
    let router;
    let wrapper;

    const shown = () => wrapper.find('[role="alert"]').exists();
    const failToLoad = async (path) => {
        guard.mockRejectedValueOnce(error);
        await expect(router.push(path)).rejects.toBe(error);
    };

    beforeEach(async () => {
        error = new Error(faker.lorem.sentence());
        guard = vi.fn();
        router = await createTestRouter([ 'home', 'first', 'second' ]);
        trackNavigation(router);
        router.beforeEach(() => guard());
        wrapper = mount(FailedNavigation, { global: { plugins: [ router ] } });
    });

    afterEach(() => {
        failedNavigation.value = null;
    });

    it('goes to the same page when they try again', async () => {
        const path = '/first?q=' + faker.lorem.word() + '#history';
        await failToLoad(path);

        expect(router.currentRoute.value.name).toBe('home');
        expect(shown()).toBe(true);

        await buttonByText(wrapper, 'Try again').trigger('click');
        await flushPromises();

        expect(router.currentRoute.value.fullPath).toBe(path);
        expect(shown()).toBe(false);
    });

    it('can be closed', async () => {
        await failToLoad('/first');
        await buttonByText(wrapper, 'Close').trigger('click');

        expect(shown()).toBe(false);
    });

    it('isn\'t shown when they\'ve since gone to another page', async () => {
        let fail;
        guard.mockReturnValueOnce(new Promise((resolve, reject) => { fail = reject; }));
        const first = router.push('/first');
        await flushPromises();
        await router.push('/second');

        fail(error);
        await expect(first).rejects.toBe(error);

        expect(router.currentRoute.value.name).toBe('second');
        expect(shown()).toBe(false);
    });

    it('isn\'t shown when a guard stops the navigation', async () => {
        guard.mockResolvedValueOnce(false);
        await router.push('/first');

        expect(router.currentRoute.value.name).toBe('home');
        expect(shown()).toBe(false);
    });
});
