import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestingPinia } from '@pinia/testing';
import { faker } from '@faker-js/faker';
import { apolloClient } from '@/common/apollo';
import { useRootStore } from '@/admin/stores/root';
import {
    beforeEach as routerBeforeEach,
    navigating,
    parseQuery,
    reloadOnChangedBuild,
    scrollBehaviour,
    stringifyQuery,
    trackNavigation,
} from '@/common/router_helpers';

vi.mock('@/common/apollo', () => ({
    apolloClient: { query: vi.fn() },
}));

const route = (name, matched = [], path = '/' + name) => ({
    name,
    path,
    fullPath: path,
    query: {},
    hash: '',
    matched: matched.map((meta) => ({ meta })),
});

const { origin, href } = window.location;

// jsdom can't navigate or reload, & its location can't be spied on, so tests that do swap it for a plain object:
// assigning window.location then replaces it, so the test can read where it went
const stubLocation = () => {
    const location = { origin, href, reload: vi.fn() };
    vi.stubGlobal('location', location);

    return location;
};

// the 403 page, keeping the URL they went to
const forbidden = (to) => ({
    name: '403',
    params: { pathMatch: to.path.substring(1).split('/') },
    query: to.query,
    hash: to.hash,
});

describe('router helpers', () => {
    it('scrolls to the saved position or the top', () => {
        const savedPosition = { top: faker.number.int(1000), left: 0 };

        expect(scrollBehaviour({}, {}, savedPosition)).toBe(savedPosition);
        expect(scrollBehaviour({}, {}, null)).toEqual({ top: 0 });
    });

    it('round trips a nested query string', () => {
        const query = { filters: { q: faker.lorem.word(), role: 'ROLE_ADMIN' }, offset: '30' };

        expect(parseQuery(stringifyQuery(query))).toEqual(query);
    });

    describe('beforeEach', () => {
        const loginUrl = '/login';
        let guard;
        let rootStore;

        beforeEach(() => {
            createTestingPinia({ createSpy: vi.fn });
            rootStore = useRootStore();
            guard = routerBeforeEach(loginUrl, useRootStore, 'admin');
            apolloClient.query.mockResolvedValue({ data: { EntrypointIntegrity: null } });
            sessionStorage.clear();
        });

        it('skips the checks when staying on the same route', async () => {
            await expect(guard(route('user-list', [ { requiresAuth: true } ]), route('user-list')))
                .resolves.toBeUndefined();
            expect(apolloClient.query).not.toHaveBeenCalled();
        });

        it('allows routes that don\'t require auth', async () => {
            await expect(guard(route('login'), route('dashboard'))).resolves.toBeUndefined();
            expect(apolloClient.query).not.toHaveBeenCalled();
        });

        it('allows a user with the route\'s role', async () => {
            rootStore.loggedIn = true;
            rootStore.hasRole = vi.fn().mockReturnValue(true);

            const to = route('user-list', [ { requiresAuth: true }, { role: 'ROLE_ADMIN' } ]);

            await expect(guard(to, route('dashboard'))).resolves.toBeUndefined();
            expect(rootStore.hasRole).toHaveBeenCalledWith('ROLE_ADMIN');
        });

        it('forbids a user without the route\'s role', async () => {
            rootStore.loggedIn = true;
            rootStore.hasRole = vi.fn().mockReturnValue(false);

            const to = route('user-list', [ { requiresAuth: true, role: 'ROLE_SUPER_ADMIN' } ]);

            await expect(guard(to, route('dashboard'))).resolves.toEqual(forbidden(to));
        });

        it('forbids a route that requires auth but has no role', async () => {
            rootStore.loggedIn = true;
            const to = route('user-list', [ { requiresAuth: true } ]);

            await expect(guard(to, route('dashboard'))).resolves.toEqual(forbidden(to));
        });

        it('needs every matched route\'s role', async () => {
            rootStore.loggedIn = true;
            rootStore.hasRole = vi.fn((role) => 'ROLE_ADMIN' === role);

            const to = route('user-edit', [
                { requiresAuth: true, role: 'ROLE_ADMIN' },
                { role: 'ROLE_SUPER_ADMIN' },
            ], '/user/' + faker.string.uuid() + '/edit');

            await expect(guard(to, route('dashboard'))).resolves.toEqual(forbidden(to));
        });

        it('decodes the path in the 403 page\'s params', async () => {
            rootStore.loggedIn = true;
            const to = route('page', [ { requiresAuth: true } ], '/caf%C3%A9/50%');

            const result = await guard(to, route('dashboard'));

            expect(result.params.pathMatch).toEqual([ 'café', '50%' ]);
        });

        describe('when the JS has changed', () => {
            const changedBuild = () => {
                rootStore.loggedIn = true;
                rootStore.hasRole = vi.fn().mockReturnValue(true);
                rootStore.entrypointIntegrityHashes.admin = faker.string.alphanumeric(64);
                apolloClient.query.mockResolvedValue({ data: { EntrypointIntegrity: faker.string.alphanumeric(64) } });
            };
            const to = route('user-list', [ { requiresAuth: true, role: 'ROLE_ADMIN' } ]);

            it('loads the page fresh', async () => {
                changedBuild();
                const { origin } = stubLocation();

                await expect(guard(to, route('dashboard'))).resolves.toBe(false);
                expect(window.location).toBe(origin + to.fullPath);
            });

            // setting the location to the URL it's at only scrolls when it has a hash
            it('reloads when already at the URL', async () => {
                changedBuild();
                const location = stubLocation();
                location.href = location.origin + to.fullPath + '#history';

                await expect(guard({ ...to, fullPath: to.fullPath + '#history', hash: '#history' }, route('dashboard')))
                    .resolves.toBe(false);
                expect(location.reload).toHaveBeenCalledOnce();
                expect(window.location).toBe(location);
            });

            it('only reloads once for a build', async () => {
                changedBuild();
                stubLocation();

                await guard(to, route('dashboard'));
                stubLocation();
                const info = vi.spyOn(globalThis.console, 'info').mockImplementation(() => {});

                await expect(guard(to, route('dashboard'))).resolves.toBeUndefined();
                expect(info).toHaveBeenCalledOnce();
            });

            // eg a tab the browser restored from its cache, with sessionStorage, after a later deploy
            it('reloads for the build again after a minute', async () => {
                vi.useFakeTimers();
                changedBuild();
                stubLocation();

                await guard(to, route('dashboard'));
                vi.advanceTimersByTime(60 * 1000);
                const { origin } = stubLocation();

                await expect(guard(to, route('dashboard'))).resolves.toBe(false);
                expect(window.location).toBe(origin + to.fullPath);
                vi.useRealTimers();
            });
        });

        it('sends the user to sign in when they\'re not logged in', async () => {
            rootStore.loggedIn = false;
            stubLocation();
            const to = route('user-list', [ { requiresAuth: true } ]);

            await expect(guard(to, route('dashboard'))).resolves.toBe(false);
            expect(window.location).toBe(loginUrl + '?_target_path=' + encodeURIComponent(to.fullPath));
            expect(apolloClient.query).not.toHaveBeenCalled();
        });
    });

    describe('trackNavigation', () => {
        // the router's hooks, called by the tests
        let hooks;

        beforeEach(() => {
            vi.useFakeTimers();
            navigating.value = false;
            hooks = {};
            trackNavigation({
                beforeEach: (hook) => { hooks.beforeEach = hook; },
                afterEach: (hook) => { hooks.afterEach = hook; },
                onError: (hook) => { hooks.onError = hook; },
            });
        });

        afterEach(() => {
            vi.useRealTimers();
        });

        it('shows navigating once it takes longer than 500ms', () => {
            hooks.beforeEach();
            vi.advanceTimersByTime(499);

            expect(navigating.value).toBe(false);

            vi.advanceTimersByTime(1);

            expect(navigating.value).toBe(true);

            hooks.afterEach();

            expect(navigating.value).toBe(false);
        });

        it('doesn\'t show navigating for a quick navigation', () => {
            hooks.beforeEach();
            vi.advanceTimersByTime(200);
            hooks.afterEach();
            vi.advanceTimersByTime(1000);

            expect(navigating.value).toBe(false);
        });

        it('stops showing navigating when it fails', () => {
            hooks.beforeEach();
            vi.advanceTimersByTime(500);
            hooks.onError();

            expect(navigating.value).toBe(false);
        });

        it('restarts the delay for each navigation', () => {
            hooks.beforeEach();
            vi.advanceTimersByTime(400);
            hooks.beforeEach();
            vi.advanceTimersByTime(400);

            expect(navigating.value).toBe(false);

            vi.advanceTimersByTime(100);

            expect(navigating.value).toBe(true);
        });
    });

    describe('reloadOnChangedBuild', () => {
        const reloadedForKey = 'buildReload:admin';
        let rootStore;
        let preloadError;
        let location;

        beforeEach(() => {
            createTestingPinia({ createSpy: vi.fn });
            rootStore = useRootStore();
            rootStore.entrypointIntegrityHashes.admin = faker.string.alphanumeric(64);
            sessionStorage.clear();
            // keeps the listener rather than adding it to the window, so each test has its own
            vi.spyOn(window, 'addEventListener').mockImplementation((type, listener) => {
                if ('vite:preloadError' === type) {
                    preloadError = listener;
                }
            });
            location = stubLocation();
            reloadOnChangedBuild(useRootStore, 'admin');
        });

        // the build it reloaded for: set when it reloads
        const reloadedFor = () => JSON.parse(sessionStorage.getItem(reloadedForKey))?.hash ?? null;

        it('reloads when the JS has changed', async () => {
            const hash = faker.string.alphanumeric(64);
            apolloClient.query.mockResolvedValue({ data: { EntrypointIntegrity: hash } });

            await preloadError();

            expect(apolloClient.query).toHaveBeenCalledWith(expect.objectContaining({
                variables: { entrypoint: 'admin' },
            }));
            expect(reloadedFor()).toBe(hash);
            expect(location.reload).toHaveBeenCalledOnce();
        });

        it('doesn\'t reload when the JS hasn\'t changed', async () => {
            apolloClient.query.mockResolvedValue({
                data: { EntrypointIntegrity: rootStore.entrypointIntegrityHashes.admin },
            });

            await preloadError();

            expect(reloadedFor()).toBeNull();
            expect(location.reload).not.toHaveBeenCalled();
        });

        it('only reloads once for a build', async () => {
            const hash = faker.string.alphanumeric(64);
            sessionStorage.setItem(reloadedForKey, JSON.stringify({ hash, at: Date.now() }));
            apolloClient.query.mockResolvedValue({ data: { EntrypointIntegrity: hash } });
            // the guard's only written when it reloads
            const setItem = vi.spyOn(Storage.prototype, 'setItem');
            const info = vi.spyOn(globalThis.console, 'info').mockImplementation(() => {});

            await preloadError();

            expect(setItem).not.toHaveBeenCalled();
            expect(location.reload).not.toHaveBeenCalled();
            expect(info).toHaveBeenCalledOnce();
        });

        it('reloads for the build again after a minute', async () => {
            const hash = faker.string.alphanumeric(64);
            sessionStorage.setItem(reloadedForKey, JSON.stringify({ hash, at: Date.now() - (60 * 1000) }));
            apolloClient.query.mockResolvedValue({ data: { EntrypointIntegrity: hash } });

            await preloadError();

            expect(location.reload).toHaveBeenCalledOnce();
        });

        it('runs one check at a time', async () => {
            let resolve;
            apolloClient.query.mockReturnValue(new Promise((r) => { resolve = r; }));

            const first = preloadError();
            await preloadError();

            expect(apolloClient.query).toHaveBeenCalledOnce();

            resolve({ data: { EntrypointIntegrity: null } });
            await first;
            apolloClient.query.mockResolvedValue({ data: { EntrypointIntegrity: null } });
            await preloadError();

            expect(apolloClient.query).toHaveBeenCalledTimes(2);
        });

        it('leaves the page as it is when the check fails', async () => {
            apolloClient.query.mockRejectedValue(new Error('Network error'));

            await expect(preloadError()).resolves.toBeUndefined();
            expect(reloadedFor()).toBeNull();
            expect(location.reload).not.toHaveBeenCalled();
        });
    });
});
