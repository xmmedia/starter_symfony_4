import qs from 'qs';
import { ref, shallowRef } from 'vue';
import { apolloClient } from '@/common/apollo';
import { RouteQuery, EntrypointIntegrityQuery } from '@/common/queries/route.query.graphql';

// a bare % (eg /user/50%) isn't valid encoding & would throw, so it's kept as it is, as vue-router does
const decodePathSegment = (segment) => {
    try {
        return decodeURIComponent(segment);
    } catch {
        return segment;
    }
};

export const scrollBehaviour = function (to, from, savedPosition) {
    if (savedPosition) {
        return savedPosition;
    } else {
        return { top: 0 };
    }
};

// set custom query resolver
export const parseQuery = function (query) {
    return qs.parse(query);
};

// set custom query stringifier
export const stringifyQuery = function (query) {
    return qs.stringify(query);
};

/* global gtag */
export const logPageView = function (to) {
    if (window.gtag) {
        gtag('event', 'page_view', {
            page_location: window.location.origin + to.fullPath,
        });
    }
};

// true when the JS has changed since the page loaded & it hasn't just reloaded for this build:
// if the HTML is still the old build after reloading (eg cached by a proxy), reloading again would only loop.
// It's only for a minute, as sessionStorage is kept when the browser restores a tab: a page restored on an old
// build days later must still reload
const shouldReloadForBuild = function (useRootStore, integrityHashKey, currentHash) {
    const loadedHash = useRootStore().entrypointIntegrityHashes[integrityHashKey];
    if (!loadedHash || !currentHash || loadedHash === currentHash) {
        return false;
    }

    const reloadedForKey = 'buildReload:' + integrityHashKey;
    // how long after reloading for a build it won't reload for it again
    const reloadGuardMs = 60 * 1000;
    try {
        const reloadedFor = JSON.parse(sessionStorage.getItem(reloadedForKey));
        if (reloadedFor?.hash === currentHash && Date.now() - reloadedFor.at < reloadGuardMs) {
            // eslint-disable-next-line no-console -- explains why a page on an old build isn't reloading
            console.info(
                'The ' + integrityHashKey + ' JS has changed, but the page just reloaded for this build, '
                + 'so it won\'t reload again yet. Loaded: ' + loadedHash + ', current: ' + currentHash,
            );

            return false;
        }

        sessionStorage.setItem(reloadedForKey, JSON.stringify({ hash: currentHash, at: Date.now() }));
    } catch {
        // storage is unavailable (such as when blocked), so reload without the guard
    }

    return true;
};

// loads the page a navigation is going to from the server, for when the JS has changed
const loadPage = function (to) {
    // prefixed with the origin so a path starting with // can't go to another site
    const url = window.location.origin + to.fullPath;
    const withoutHash = (value) => value.split('#')[0];

    // on the first page or going back, the browser's already at the URL: if it has a hash, setting it again only
    // scrolls, so reload instead
    if (withoutHash(url) === withoutHash(window.location.href)) {
        window.location.reload();
    } else {
        window.location = url;
    }
};

export const navigating = ref(false);
// the route they were going to when it failed to load, such as when the guard's query got no response. null once
// another navigation starts. failed_navigation.vue shows a message while it's set
export const failedNavigation = shallowRef(null);

// call before adding the router's guards, so it knows about a navigation before they can fail
export const trackNavigation = function (router) {
    let timer = null;
    let latest = null;
    const done = () => {
        clearTimeout(timer);
        navigating.value = false;
    };

    router.beforeEach((to) => {
        latest = to;
        failedNavigation.value = null;

        clearTimeout(timer);
        // delayed so quick navigations don't flicker
        timer = setTimeout(() => {
            navigating.value = true;
        }, 500);
    });
    router.afterEach(done);
    router.onError((error, to) => {
        done();

        // if they've since gone somewhere else, it doesn't matter that this one failed
        if (to === latest) {
            failedNavigation.value = to;
        }
    });
};

export const beforeEach = function (loginUrl, useRootStore, integrityHashKey) {
    return async (to, from) => {
        // don't do any checks if we're staying on the same route
        // this is most likely when changing the query string
        if (typeof to.name !== 'undefined' && typeof from.name !== 'undefined' && to.name === from.name) {
            return;
        }

        const requiresAuth = to.matched.some((record) => record.meta.requiresAuth);
        const rootStore = useRootStore();

        if (requiresAuth) {
            if (!rootStore.loggedIn) {
                window.location = loginUrl + '?_target_path=' + encodeURIComponent(to.fullPath);

                return false;
            }

            // if they've been signed out, Me is denied & sessionLink holds this until they sign back in
            const result = await apolloClient.query({
                query: RouteQuery,
                variables: {
                    entrypoint: integrityHashKey,
                },
            });

            // JS files have changed, so load the target page fresh
            if (shouldReloadForBuild(useRootStore, integrityHashKey, result.data.EntrypointIntegrity)) {
                loadPage(to);

                return false;
            }

            // every matched route's role, so a section's page can need more than the section (eg its edit page)
            const roles = to.matched.map((record) => record.meta?.role).filter(Boolean);

            // this route requires auth, therefore check if they have the right role
            // keeps the URL they went to, rather than showing the 403 page at /
            if (!roles.length || !roles.every((role) => rootStore.hasRole(role))) {
                return {
                    name: '403',
                    // to.path is encoded & the router encodes params again
                    params: { pathMatch: to.path.substring(1).split('/').map(decodePathSegment) },
                    query: to.query,
                    hash: to.hash,
                };
            }
        }
    };
};

// a dynamic import fails when a deploy has removed the chunk, so reload if the JS has changed
// (a failed request, such as when offline, leaves the page as is)
// several imports can fail at once (such as a chunk & its CSS), so only one check runs at a time
export const reloadOnChangedBuild = function (useRootStore, integrityHashKey) {
    let checking = false;

    window.addEventListener('vite:preloadError', async () => {
        if (checking) {
            return;
        }

        checking = true;

        try {
            const { data } = await apolloClient.query({
                query: EntrypointIntegrityQuery,
                variables: {
                    entrypoint: integrityHashKey,
                },
            });
            if (shouldReloadForBuild(useRootStore, integrityHashKey, data.EntrypointIntegrity)) {
                window.location.reload();
            }
        } catch {
            // the import failure is already reported, so there's nothing more to do
        } finally {
            checking = false;
        }
    });
};
