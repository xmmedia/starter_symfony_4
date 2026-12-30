import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestingPinia } from '@pinia/testing';
import { faker } from '@faker-js/faker';
import router from '@/admin/router';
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

const id = faker.string.uuid();

describe('the admin router', () => {
    const signedInAs = (roles) => createTestingPinia({
        createSpy: vi.fn,
        initialState: { rootStore: { isReady: true, user: { roles } } },
    });

    beforeEach(() => {
        apolloClient.query.mockResolvedValue({ data: { EntrypointIntegrity: null } });
    });

    it.each([
        [ '/admin', 'admin-dashboard', 'ROLE_ADMIN' ],
        [ '/admin/user', 'admin-user', 'ROLE_ADMIN' ],
        [ '/admin/user/add', 'admin-user-add', 'ROLE_ADMIN' ],
        [ `/admin/user/${id}/view`, 'admin-user-view', 'ROLE_ADMIN' ],
        [ `/admin/user/${id}/edit`, 'admin-user-edit', 'ROLE_ADMIN' ],
        [ '/admin/auth-log', 'admin-auth-log', 'ROLE_ADMIN' ],
        [ `/admin/auth-log/${id}/view`, 'admin-auth-log-view', 'ROLE_ADMIN' ],
        [ '/admin/messenger-queue', 'admin-messenger-queue', 'ROLE_SUPER_ADMIN' ],
        [ '/admin/messenger-queue/1/view', 'admin-messenger-queue-view', 'ROLE_SUPER_ADMIN' ],
        [ '/admin/pattern-library', 'pattern-library', 'ROLE_SUPER_ADMIN' ],
    ])('has %s as %s, for %s', (path, name, role) => {
        expect(router.resolve(path)).toMatchObject({ name, meta: { requiresAuth: true, role } });
    });

    // a new page without them would be open to anyone who has the URL
    it('requires auth & an admin role for every page but the errors', () => {
        const pages = router.getRoutes().filter(({ name }) => ![ '403', '404' ].includes(name));
        const open = pages.filter(({ path }) => {
            const { meta } = router.resolve(path.replace(/:\w+/g, id));

            return true !== meta.requiresAuth || ![ 'ROLE_ADMIN', 'ROLE_SUPER_ADMIN' ].includes(meta.role);
        });

        expect(pages.length).toBeGreaterThan(0);
        expect(open).toEqual([]);
    });

    it('shows the 403 page at the URL when they don\'t have the role', async () => {
        signedInAs([ 'ROLE_ADMIN' ]);

        await router.push('/admin/messenger-queue');

        expect(router.currentRoute.value).toMatchObject({ name: '403', path: '/admin/messenger-queue' });
    });

    it('shows the page when they have the role & logs the view', async () => {
        const gtag = vi.fn();
        vi.stubGlobal('gtag', gtag);
        signedInAs([ 'ROLE_ADMIN' ]);

        await router.push('/admin');

        expect(router.currentRoute.value.name).toBe('admin-dashboard');
        expect(gtag).toHaveBeenCalledWith('event', 'page_view', { page_location: window.location.origin + '/admin' });
    });

    it('shows the 404 page for an unknown URL', async () => {
        signedInAs([ 'ROLE_ADMIN' ]);

        await router.push('/admin/' + id);

        expect(router.currentRoute.value.name).toBe('404');
    });

    it('logs a page that doesn\'t load', async () => {
        signedInAs([ 'ROLE_ADMIN' ]);
        const error = new Error(faker.lorem.sentence());
        const removeRoute = router.addRoute({ path: '/admin-fails', component: () => Promise.reject(error) });

        await expect(router.push('/admin-fails')).rejects.toBe(error);

        expect(logUnexpectedError).toHaveBeenCalledWith(error);
        removeRoute();
    });
});
