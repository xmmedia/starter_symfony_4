import { createMemoryHistory, createRouter } from 'vue-router';

const Page = { template: '<div></div>' };

/**
 * A router with a route per name at /<name>, for components that link to routes or use the
 * navigation guards. It's on the first route.
 */
export const createTestRouter = async (names = [ 'home' ]) => {
    const router = createRouter({
        history: createMemoryHistory(),
        routes: names.map((name) => ({ name, path: '/' + name, component: Page })),
    });

    await router.push({ name: names[0] });

    return router;
};
