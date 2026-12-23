import { computed } from 'vue';
import { createMemoryHistory, createRouter, matchedRouteKey } from 'vue-router';

const Page = { template: '<div></div>' };

/**
 * A router for components that link to routes or use the navigation guards. Each route is a name, at /<name>, or a
 * { name, path } for a route that takes params (eg { name: 'admin-user-view', path: '/user/:userId/view' }), as
 * a link's params that aren't in the path are dropped (with a warning). It's on the first route, so that one can't
 * take params. The options are added to the router's (eg the app's parseQuery & stringifyQuery, for nested queries).
 */
export const createTestRouter = async (routes = [ 'home' ], options = {}) => {
    const records = routes.map((route) => {
        if ('string' === typeof route) {
            return { name: route, path: '/' + route, component: Page };
        }

        return { ...route, component: Page };
    });
    const router = createRouter({ history: createMemoryHistory(), routes: records, ...options });

    await router.push({ name: records[0].name });

    return router;
};

/**
 * Global mount options for a component that adds route guards (eg addLeaveConfirmation()) but isn't rendered by a
 * route: provides the current route's record, as RouterView does, so the guards are added to it. To test a leave guard
 * runs, render the component through a route & RouterView instead (see form_button.spec.js).
 */
export const routeGlobals = (router) => ({
    plugins: [ router ],
    provide: { [matchedRouteKey]: computed(() => router.currentRoute.value.matched[0]) },
});
