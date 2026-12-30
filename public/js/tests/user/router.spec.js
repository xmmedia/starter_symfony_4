import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestingPinia } from '@pinia/testing';
import { faker } from '@faker-js/faker';
import router from '@/user/router';
import { apolloClient } from '@/common/apollo';
import { logUnexpectedError } from '@/common/lib';

vi.mock('@/common/apollo', () => ({
    apolloClient: { query: vi.fn() },
}));
vi.mock('@/common/lib', async (importOriginal) => ({
    ...(await importOriginal()),
    logUnexpectedError: vi.fn(),
}));

// jsdom can't scroll. Not a stubbed global, as the router can still scroll after a test has finished
window.scrollTo = () => {};

describe('the user router', () => {
    beforeEach(() => {
        apolloClient.query.mockResolvedValue({ data: { EntrypointIntegrity: null } });
        createTestingPinia({
            createSpy: vi.fn,
            initialState: { rootStore: { isReady: true, user: { roles: [ 'ROLE_USER' ] } } },
        });
    });

    it.each([
        [ '/login', 'login' ],
        [ '/recover/initiate', 'user-recover-initiate' ],
        [ '/recover/reset', 'user-recover-reset' ],
        [ '/activate', 'user-activate' ],
        [ '/verify', 'user-verify' ],
    ])('has %s as %s, for anyone', (path, name) => {
        const route = router.resolve(path);

        expect(route.name).toBe(name);
        expect(route.meta).not.toHaveProperty('requiresAuth');
    });

    it.each([
        [ '/dashboard', 'dashboard' ],
        [ '/profile/edit', 'user-profile-edit' ],
        [ '/profile/password', 'user-profile-edit-password' ],
    ])('has %s as %s, for signed in users', (path, name) => {
        expect(router.resolve(path)).toMatchObject({ name, meta: { requiresAuth: true, role: 'ROLE_USER' } });
    });

    it.each([
        [ '/recover', 'user-recover-initiate' ],
        [ '/profile', 'user-profile-edit' ],
        [ '/' + faker.string.uuid(), '404' ],
    ])('goes from %s to %s', async (path, name) => {
        await router.push(path);

        expect(router.currentRoute.value.name).toBe(name);
    });

    it('logs a page that doesn\'t load', async () => {
        const error = new Error(faker.lorem.sentence());
        const removeRoute = router.addRoute({ path: '/user-fails', component: () => Promise.reject(error) });

        await expect(router.push('/user-fails')).rejects.toBe(error);

        expect(logUnexpectedError).toHaveBeenCalledWith(error);
        removeRoute();
    });
});
