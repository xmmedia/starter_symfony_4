import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { createHead } from '@unhead/vue/client';
import { faker } from '@faker-js/faker';
import UserView from '@/admin/user/view.vue';
import AdminDelete from '@/admin/admin_delete/index.vue';
import ActionMenu from '@/common/action_menu.vue';
import Copy from '@/common/copy.vue';
import { useRootStore } from '@/admin/stores/root';
import { GetUserViewQuery } from '@/admin/queries/user.query.graphql';
import { AdminUserActivateMutation, AdminUserDeleteMutation } from '@/admin/queries/user.mutation.graphql';
import { adminGlobals, restoreDomStubs, stubDom } from '@tests/helpers/components_dom';
import { createTestRouter } from '@tests/helpers/router';
import { buttonByText, confirmButtons, graphQlError, normalizedText } from '@tests/helpers/wrapper';
import {
    mutationOf,
    refetchOf,
    rejectQuery,
    resetApollo,
    resolveQuery,
    variablesOf,
} from '@tests/helpers/apollo_composable';

vi.mock('@vue/apollo-composable', async () => await import('@tests/helpers/apollo_composable'));

const ADMIN = [ 'ROLE_ADMIN' ];
const SUPER_ADMIN = [ 'ROLE_ADMIN', 'ROLE_SUPER_ADMIN' ];

const serverUser = (overrides = {}) => ({
    userId: faker.string.uuid(),
    email: faker.internet.email(),
    name: faker.person.fullName(),
    active: true,
    verified: true,
    roles: [ 'ROLE_USER' ],
    loginCount: 0,
    lastLogin: null,
    userData: { phoneNumber: null },
    ...overrides,
});

describe('the user view', () => {
    let router;
    let refreshAuthLog;
    let refreshSuppression;

    const mountView = async (user = null, { roles = ADMIN, currentUser = {} } = {}) => {
        const pinia = createTestingPinia({ stubActions: false, createSpy: vi.fn });
        const rootStore = useRootStore(pinia);
        rootStore.updateUser({ userId: faker.string.uuid(), roles, isImpersonating: false, ...currentUser });
        rootStore.ready();

        router = await createTestRouter([
            'admin-user',
            { name: 'admin-user-view', path: '/user/:userId/view' },
            { name: 'admin-user-edit', path: '/user/:userId/edit' },
        ]);
        const userId = user?.userId ?? faker.string.uuid();
        await router.push({ name: 'admin-user-view', params: { userId } });

        const wrapper = mount(UserView, {
            props: { userId },
            attachTo: document.body,
            global: {
                plugins: [ pinia, router, createHead() ],
                components: { ...adminGlobals.components, ActionMenu, AdminDelete },
                stubs: {
                    teleport: true,
                    AuthLog: { template: '<div />', methods: { refresh: refreshAuthLog } },
                    PostmarkSuppression: { template: '<div />', methods: { refresh: refreshSuppression } },
                    LastLogin: true,
                },
            },
        });
        if (user) {
            resolveQuery(GetUserViewQuery, { User: user });
            await flushPromises();
        }

        return wrapper;
    };
    const menuItems = (wrapper) => {
        return wrapper.getComponent(ActionMenu).get('[popover]').findAll('a, button').map((item) => item.text());
    };
    const editLink = (wrapper) => wrapper.findAll('a').find((link) => 'Edit User' === link.text());
    // the text beside the label
    const valueOf = (wrapper, label) => normalizedText(wrapper.findAll('.record_view-item')
        .find((item) => label === item.get('.record_view-item_label').text())
        .get('.record_view-item_value'));
    const confirmDelete = async (wrapper) => {
        await buttonByText(wrapper, 'Delete User').trigger('click');
        await flushPromises();
        await confirmButtons(wrapper).confirm.trigger('click');
        // it's sent after a second
        await vi.advanceTimersByTimeAsync(1000);
    };

    beforeAll(stubDom);
    afterAll(restoreDomStubs);

    beforeEach(() => {
        resetApollo();
        vi.useFakeTimers();
        refreshAuthLog = vi.fn();
        refreshSuppression = vi.fn();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('loads the user', async () => {
        const wrapper = await mountView();

        expect(variablesOf(GetUserViewQuery)).toEqual({ userId: wrapper.props('userId') });
        expect(wrapper.text()).toContain('Loading user…');
        expect(buttonByText(wrapper, 'Refresh')).toBeUndefined();
    });

    it('says when the user isn\'t found', async () => {
        const wrapper = await mountView();
        resolveQuery(GetUserViewQuery, { User: null });
        await flushPromises();

        expect(wrapper.text()).toContain('The user could not be found.');
    });

    it('says when the user can\'t be loaded', async () => {
        const wrapper = await mountView();
        rejectQuery(GetUserViewQuery);
        await flushPromises();

        expect(wrapper.text()).toContain('There was a problem loading the user.');
    });

    it('shows the user', async () => {
        const user = serverUser({
            // a + has to be encoded in the login link, or it's read as a space
            email: 'a+b@example.com',
            userData: { phoneNumber: { phoneNumber: '+17804928000', extension: null } },
        });
        const wrapper = await mountView(user);

        expect(valueOf(wrapper, 'Name')).toBe(user.name);
        expect(wrapper.get('a[href^="mailto:"]').attributes('href')).toBe('mailto:' + user.email);
        expect(valueOf(wrapper, 'Phone Number')).toBe('(780) 492-8000');
        expect(valueOf(wrapper, 'Account Status')).toBe('Active');
        expect(valueOf(wrapper, 'System Role')).toBe('User');

        const loginLink = window.location.origin + '/login?magic=1&email=a%2Bb%40example.com';
        expect(valueOf(wrapper, 'Request Login Link')).toBe(loginLink);
        expect(wrapper.findAllComponents(Copy).map((copy) => copy.props('text')))
            .toEqual([ user.email, '(780) 492-8000', loginLink ]);
    });

    it('shows a dash when there\'s no phone number', async () => {
        const wrapper = await mountView(serverUser({ userData: null }));

        expect(valueOf(wrapper, 'Phone Number')).toBe('–');
    });

    describe('the actions', () => {
        it.each([
            [
                'active & verified',
                { active: true, verified: true },
                [ 'Send Login Link', 'Send Password Reset', 'Deactivate User' ],
            ],
            [
                'active & not verified',
                { active: true, verified: false },
                [ 'Resend Activation Email', 'Send Password Reset', 'Manually Verify User', 'Deactivate User' ],
            ],
            [ 'inactive & verified', { active: false, verified: true }, [ 'Activate User' ] ],
        ])('are the ones for a user who\'s %s', async (label, state, expected) => {
            const wrapper = await mountView(serverUser(state));

            expect(menuItems(wrapper)).toEqual(expected);
            expect(editLink(wrapper).attributes('href')).toBe(`/user/${wrapper.props('userId')}/edit`);
            expect(buttonByText(wrapper, 'Delete User')).toBeDefined();
        });

        it('aren\'t shown to an admin for a super admin', async () => {
            const wrapper = await mountView(serverUser({ roles: [ 'ROLE_SUPER_ADMIN' ] }));

            expect(wrapper.findComponent(ActionMenu).exists()).toBe(false);
            expect(editLink(wrapper)).toBeUndefined();
            expect(buttonByText(wrapper, 'Delete User')).toBeUndefined();
        });

        it('update the user once they\'re deactivated', async () => {
            const wrapper = await mountView(serverUser());

            await buttonByText(wrapper, 'Deactivate User').trigger('click');
            await flushPromises();

            expect(mutationOf(AdminUserActivateMutation)).toHaveBeenCalledOnce();
            expect(valueOf(wrapper, 'Account Status')).toBe('Inactive');
        });
    });

    describe('impersonating', () => {
        const canImpersonate = async (...args) => menuItems(await mountView(...args)).includes('Impersonate User');

        it('is for super admins', async () => {
            await expect(canImpersonate(serverUser(), { roles: SUPER_ADMIN })).resolves.toBe(true);
        });

        it('isn\'t for admins', async () => {
            await expect(canImpersonate(serverUser())).resolves.toBe(false);
        });

        it.each([
            [ 'an inactive user', { active: false } ],
            [ 'an unverified user', { verified: false } ],
        ])('isn\'t possible for %s', async (label, state) => {
            await expect(canImpersonate(serverUser(state), { roles: SUPER_ADMIN })).resolves.toBe(false);
        });

        it('isn\'t possible for themselves', async () => {
            const user = serverUser();

            await expect(canImpersonate(user, { roles: SUPER_ADMIN, currentUser: { userId: user.userId } }))
                .resolves.toBe(false);
        });

        it('isn\'t possible while already impersonating', async () => {
            await expect(canImpersonate(serverUser(), { roles: SUPER_ADMIN, currentUser: { isImpersonating: true } }))
                .resolves.toBe(false);
        });
    });

    it('refreshes the user, their authentication history & email status', async () => {
        const wrapper = await mountView(serverUser());

        await buttonByText(wrapper, 'Refresh').trigger('click');

        expect(refetchOf(GetUserViewQuery)).toHaveBeenCalledOnce();
        expect(refreshAuthLog).toHaveBeenCalledOnce();
        expect(refreshSuppression).toHaveBeenCalledOnce();
    });

    describe('deleting', () => {
        it('deletes the user, says so, then returns to the list', async () => {
            const user = serverUser();
            const wrapper = await mountView(user);

            await confirmDelete(wrapper);

            expect(mutationOf(AdminUserDeleteMutation)).toHaveBeenCalledWith({ userId: user.userId });
            expect(wrapper.text()).toContain('The user has been deleted.');
            expect(router.currentRoute.value.name).toBe('admin-user-view');

            await vi.advanceTimersByTimeAsync(1500);

            expect(router.currentRoute.value.name).toBe('admin-user');
        });

        it('alerts & shows the user again when it fails', async () => {
            vi.stubGlobal('alert', vi.fn());
            vi.stubGlobal('scrollTo', vi.fn());
            const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
            mutationOf(AdminUserDeleteMutation).mockRejectedValue(graphQlError('Forbidden', 'FORBIDDEN'));
            const user = serverUser();
            const wrapper = await mountView(user);

            await confirmDelete(wrapper);
            await vi.advanceTimersByTimeAsync(1500);

            expect(alert).toHaveBeenCalledWith('There was a problem deleting the user. Please try again later.');
            expect(consoleError).toHaveBeenCalled();
            expect(valueOf(wrapper, 'Name')).toBe(user.name);
            expect(router.currentRoute.value.name).toBe('admin-user-view');
        });
    });
});
