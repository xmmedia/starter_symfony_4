import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import { createPinia } from 'pinia';
import { faker } from '@faker-js/faker';
import * as Sentry from '@sentry/vue';
import { initSentry } from '@/common/sentry';
import { useRootStore } from '@/admin/stores/root';

vi.mock('@sentry/vue', () => ({
    init: vi.fn(),
    createSentryPiniaPlugin: vi.fn(() => () => {}),
    setUser: vi.fn(),
}));

describe('initSentry', () => {
    const dsn = 'https://' + faker.string.alphanumeric(32) + '@sentry.example.com/1';
    let app;
    let pinia;

    beforeEach(() => {
        vi.stubEnv('PROD', true);
        vi.stubEnv('VITE_SENTRY_DSN', dsn);
        app = {};
        pinia = createPinia();
    });

    afterEach(() => {
        vi.unstubAllEnvs();
    });

    // the options passed to Sentry.init()
    const options = () => Sentry.init.mock.calls[0][0];

    it.each([
        [ 'not a production build', 'PROD', false ],
        [ 'there\'s no DSN', 'VITE_SENTRY_DSN', '' ],
    ])('does nothing when %s', (label, name, value) => {
        vi.stubEnv(name, value);

        initSentry(app, pinia, useRootStore);

        expect(Sentry.init).not.toHaveBeenCalled();
    });

    it('sets up Sentry from the env', () => {
        const environment = faker.lorem.word();
        const release = faker.git.commitSha();
        vi.stubEnv('VITE_SENTRY_ENVIRONMENT', environment);
        vi.stubEnv('VITE_SENTRY_RELEASE', release);

        initSentry(app, pinia, useRootStore);

        expect(options()).toEqual(expect.objectContaining({ app, dsn, environment, release, attachProps: false }));
        expect(Sentry.createSentryPiniaPlugin).toHaveBeenCalled();
    });

    describe('ignoreErrors', () => {
        const ignored = (message) => options().ignoreErrors.some((pattern) => pattern.test(message));

        beforeEach(() => {
            initSentry(app, pinia, useRootStore);
        });

        it.each([
            'Failed to fetch',
            'NetworkError when attempting to fetch resource.',
            'Load failed',
        ])('ignores a failed fetch: %s', (message) => {
            expect(ignored(message)).toBe(true);
        });

        it.each([
            'Failed to fetch dynamically imported module: https://example.com/build/user.js',
            'TypeError: Failed to fetch',
            faker.lorem.sentence(),
        ])('sends: %s', (message) => {
            expect(ignored(message)).toBe(false);
        });
    });

    describe('beforeSend', () => {
        const event = (...messages) => ({
            level: 'error',
            exception: { values: messages.map((value) => ({ value })) },
        });

        beforeEach(() => {
            initSentry(app, pinia, useRootStore);
        });

        it.each([
            'Failed to fetch dynamically imported module: https://example.com/build/user.js',
            'error loading dynamically imported module: https://example.com/build/user.js',
            'Importing a module script failed.',
            'Unable to preload CSS for /build/assets/admin.css',
        ])('groups a file that failed to load into one issue, as a warning: %s', (message) => {
            const result = options().beforeSend(event(message));

            expect(result.fingerprint).toEqual([ 'file-load-failure' ]);
            expect(result.level).toBe('warning');
        });

        it('checks the last exception, the one that was thrown', () => {
            const result = options().beforeSend(event('Importing a module script failed.', faker.lorem.sentence()));

            expect(result.fingerprint).toBeUndefined();
            expect(result.level).toBe('error');
        });

        it.each([
            [ 'another error', event(faker.lorem.sentence()) ],
            [ 'a message without an exception', { level: 'info', message: faker.lorem.sentence() } ],
        ])('leaves %s as it is', (label, original) => {
            const copy = structuredClone(original);

            expect(options().beforeSend(original)).toEqual(copy);
        });
    });

    it('sets the user as they sign in & out', async () => {
        initSentry(app, pinia, useRootStore);
        const rootStore = useRootStore(pinia);

        expect(Sentry.setUser).toHaveBeenLastCalledWith(null);

        const userId = faker.string.uuid();
        rootStore.updateUser({ userId, email: faker.internet.email() });
        await nextTick();

        expect(Sentry.setUser).toHaveBeenLastCalledWith({ id: userId });

        rootStore.user = null;
        await nextTick();

        expect(Sentry.setUser).toHaveBeenLastCalledWith(null);
    });

    it('doesn\'t stop the app loading when Sentry fails', () => {
        const error = new Error(faker.lorem.sentence());
        Sentry.init.mockImplementation(() => {
            throw error;
        });
        const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});

        expect(() => initSentry(app, pinia, useRootStore)).not.toThrow();
        expect(consoleError).toHaveBeenCalledWith(error);
    });
});
