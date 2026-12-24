import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getActivePinia } from 'pinia';
import { flushPromises } from '@vue/test-utils';
import { faker } from '@faker-js/faker';
import { apolloClient } from '@/common/apollo';
import { reloadOnChangedBuild } from '@/common/router_helpers';
import { initSentry } from '@/common/sentry';
import { useSessionStore } from '@/common/session';
import { startApp } from '@/common/start_app';
import { useRootStore } from '@/admin/stores/root';
import { MeQuery } from '@/admin/queries/user.query.graphql';
import { createTestRouter } from '@tests/helpers/router';

vi.mock('@/common/apollo', () => ({
    apolloClient: { query: vi.fn() },
}));
vi.mock('@/common/router_helpers', () => ({ reloadOnChangedBuild: vi.fn() }));
vi.mock('@/common/sentry', () => ({ initSentry: vi.fn() }));

describe('startApp', () => {
    let user;
    let app;

    const page = () => document.querySelector('#app');
    const start = async (App) => {
        await startApp({
            entrypoint: 'admin',
            App,
            router: await createTestRouter(),
            useRootStore,
            meQuery: MeQuery,
            components: { OwnComponent: { template: '<i>own</i>' } },
        });
        app = page().__vue_app__;
        await flushPromises();
    };

    beforeEach(() => {
        document.body.innerHTML = '<div id="app">Loading…</div>';
        user = { userId: faker.string.uuid(), roles: [ 'ROLE_ADMIN' ] };
        apolloClient.query.mockResolvedValue({ data: { Me: user } });
    });

    afterEach(() => {
        app?.unmount();
        app = null;
    });

    it('loads the user, then mounts the app', async () => {
        let answer;
        apolloClient.query.mockReturnValue(new Promise((resolve) => {
            answer = resolve;
        }));
        const starting = start({
            setup: () => ({ rootStore: useRootStore() }),
            template: '{{ rootStore.loggedIn }} {{ rootStore.user.userId }}',
        });
        await flushPromises();

        expect(apolloClient.query).toHaveBeenCalledWith({ query: MeQuery });
        expect(page().textContent).toBe('Loading…');

        answer({ data: { Me: user } });
        await starting;

        expect(page().textContent).toBe('true ' + user.userId);
        expect(useSessionStore().user).toEqual(user);
    });

    it('mounts the app when they aren\'t signed in', async () => {
        apolloClient.query.mockResolvedValue({ data: { Me: null } });

        await start({
            setup: () => ({ rootStore: useRootStore() }),
            template: '{{ rootStore.isReady }} {{ rootStore.loggedIn }}',
        });

        expect(page().textContent).toBe('true false');
    });

    it('registers the common components, the app\'s own, the router & v-focus', async () => {
        await start({
            template: '<Alert type="info">common</Alert><OwnComponent /><RouterView /><input v-focus="true">',
        });

        expect(page().querySelector('.alert').textContent).toContain('common');
        expect(page().querySelector('i').textContent).toBe('own');
        expect(document.activeElement).toBe(page().querySelector('input'));
    });

    it('sets up Sentry before the store\'s created, as Pinia only adds plugins to later stores', async () => {
        let stores;
        initSentry.mockImplementationOnce((_app, pinia) => {
            stores = Object.keys(pinia.state.value);
        });

        await start({ template: '' });

        expect(stores).toEqual([]);
        expect(Object.keys(getActivePinia().state.value)).toContain('rootStore');
    });

    describe('reloading after a deploy', () => {
        const script = (entrypoint, integrity) => {
            const element = document.createElement('script');
            element.dataset.entry = entrypoint;
            element.integrity = integrity;
            document.body.append(element);
        };

        it('keeps the hash of the entry point\'s script, to tell when it\'s changed', async () => {
            const hash = 'sha384-' + faker.string.alphanumeric(64);
            script('user', 'sha384-other');
            script('admin', hash);

            await start({ template: '' });

            expect(useSessionStore().entrypointIntegrityHashes.admin).toBe(hash);
            expect(reloadOnChangedBuild).toHaveBeenCalledWith(useRootStore, 'admin');
        });

        it('has no hash when the script doesn\'t, eg in dev', async () => {
            script('admin', '');

            await start({ template: '' });

            expect(useSessionStore().entrypointIntegrityHashes.admin).toBeNull();
        });
    });

    it('alerts & logs when the user can\'t be loaded, without mounting the app', async () => {
        vi.stubGlobal('alert', vi.fn());
        const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
        apolloClient.query.mockRejectedValue(new Error('Failed to fetch'));

        await start({ template: 'mounted' });

        expect(alert).toHaveBeenCalledWith(expect.stringContaining('There was an error loading the page.'));
        expect(consoleError).toHaveBeenCalled();
        expect(page().textContent).toBe('Loading…');
    });
});
