import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { RouterView } from 'vue-router';
import { createTestingPinia } from '@pinia/testing';
import { faker } from '@faker-js/faker';
import EditUser from '@/admin/user/edit.vue';
import FormButton from '@/common/form_button.vue';
import FormError from '@/common/form_error.vue';
import Alert from '@/common/alert.vue';
import { useRootStore } from '@/admin/stores/root';
import { apolloClient } from '@/common/apollo';
import { formatPhone } from '@/common/lib';
import { AdminUserUpdateMutation } from '@/admin/queries/user.mutation.graphql';
import { GetUserQuery } from '@/admin/queries/user.query.graphql';
import { adminGlobals } from '@tests/helpers/components_dom';
import { createTestRouter } from '@tests/helpers/router';
import { fieldByLabel, graphQlError, normalizedText, submitForm } from '@tests/helpers/wrapper';
import {
    mutationOf,
    rejectQuery,
    resetApollo,
    resolveQuery,
    variablesOf,
} from '@tests/helpers/apollo_composable';

vi.mock('@vue/apollo-composable', async () => await import('@tests/helpers/apollo_composable'));
vi.mock('@/common/apollo', () => ({
    apolloClient: { query: vi.fn() },
}));
// the password's compromised rule checks haveibeenpwned
vi.mock('hibp', () => ({
    pwnedPassword: vi.fn().mockResolvedValue(0),
}));

const updateUser = () => mutationOf(AdminUserUpdateMutation);

const signedInAs = (roles) => {
    const pinia = createTestingPinia({ stubActions: false, createSpy: vi.fn });
    const rootStore = useRootStore(pinia);
    rootStore.updateUser({
        userId: faker.string.uuid(),
        email: faker.internet.email(),
        firstName: faker.person.firstName(),
        lastName: faker.person.lastName(),
        roles,
    });
    rootStore.ready();

    return pinia;
};

const serverUser = (overrides = {}) => ({
    userId: faker.string.uuid(),
    email: faker.internet.email(),
    roles: [ 'ROLE_USER' ],
    firstName: faker.person.firstName(),
    lastName: faker.person.lastName(),
    userData: { phoneNumber: { phoneNumber: '+17804928000', extension: null } },
    ...overrides,
});

// the edit page's routed as in the admin app, so its user ID comes from the route & RouterView gives it the leave guards
const mountEditUser = async (roles = [ 'ROLE_USER', 'ROLE_ADMIN' ], userId = faker.string.uuid()) => {
    const pinia = signedInAs(roles);
    const router = await createTestRouter([ 'admin-user', { name: 'admin-user-view', path: '/user/:userId/view' } ]);
    router.addRoute({ name: 'admin-user-edit', path: '/user/:userId/edit', component: EditUser, props: true });
    await router.push({ name: 'admin-user-edit', params: { userId } });

    const wrapper = mount(RouterView, {
        global: {
            plugins: [ pinia, router ],
            components: { ...adminGlobals.components, FormError, FormButton, Alert },
        },
    });

    return { router, wrapper, userId };
};

// mounts the page & answers its user query with the user
const mountLoadedUser = async (user = serverUser(), roles, userId) => {
    const mounted = await mountEditUser(roles, userId ?? user.userId);
    resolveQuery(GetUserQuery, { User: user });
    await flushPromises();

    return { ...mounted, user };
};

const roleOptions = (wrapper) => fieldByLabel(wrapper, 'Role').findAll('option').map((option) => option.element.value);

describe('EditUser', () => {
    beforeEach(() => {
        resetApollo();
        vi.useFakeTimers();
        document.body.innerHTML = '<div id="header-page-title"></div><div id="header-actions"></div>';
        vi.stubGlobal('alert', vi.fn());
        vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
        apolloClient.query.mockResolvedValue({ data: { Users: [] } });
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('loads the user named in the route, & says so until it arrives', async () => {
        const { wrapper, userId } = await mountEditUser();

        expect(variablesOf(GetUserQuery)).toEqual({ userId });
        expect(wrapper.text()).toContain('Loading user…');
    });

    it('fills the form with the user', async () => {
        const user = serverUser({ roles: [ 'ROLE_ADMIN' ] });
        const { wrapper } = await mountLoadedUser(user);

        expect(fieldByLabel(wrapper, 'Email').element.value).toBe(user.email);
        expect(fieldByLabel(wrapper, 'First name').element.value).toBe(user.firstName);
        expect(fieldByLabel(wrapper, 'Last name').element.value).toBe(user.lastName);
        expect(fieldByLabel(wrapper, 'Role').element.value).toBe('ROLE_ADMIN');
        expect(fieldByLabel(wrapper, 'Phone number').element.value).toBe(formatPhone(user.userData.phoneNumber));
    });

    it('says so when there\'s no such user', async () => {
        const { wrapper } = await mountEditUser();

        resolveQuery(GetUserQuery, { User: null });
        await flushPromises();

        expect(wrapper.text()).toContain('Unable to find the user. Please try again later.');
    });

    it('says so when the user can\'t be loaded', async () => {
        const { wrapper } = await mountEditUser();

        rejectQuery(GetUserQuery, new Error('Network down'));
        await flushPromises();

        expect(wrapper.text()).toContain('There was a problem loading the user. Please try again later.');
    });

    it('offers the roles an admin can give, not super admin', async () => {
        const { wrapper } = await mountLoadedUser(serverUser(), [ 'ROLE_USER', 'ROLE_ADMIN' ]);

        expect(roleOptions(wrapper)).toEqual([ 'ROLE_USER', 'ROLE_ADMIN' ]);
    });

    it('offers every role to a super admin', async () => {
        const { wrapper } = await mountLoadedUser(serverUser(), [ 'ROLE_USER', 'ROLE_ADMIN', 'ROLE_SUPER_ADMIN' ]);

        expect(roleOptions(wrapper)).toEqual([ 'ROLE_USER', 'ROLE_ADMIN', 'ROLE_SUPER_ADMIN' ]);
    });

    it('won\'t let an admin change a super admin', async () => {
        const { wrapper } = await mountLoadedUser(serverUser({ roles: [ 'ROLE_SUPER_ADMIN' ] }), [ 'ROLE_USER', 'ROLE_ADMIN' ]);

        expect(wrapper.text()).toContain('Only a super admin can change a super admin.');
        expect(wrapper.find('form').exists()).toBe(false);
    });

    it('lets a super admin change a super admin', async () => {
        const { wrapper } = await mountLoadedUser(
            serverUser({ roles: [ 'ROLE_SUPER_ADMIN' ] }),
            [ 'ROLE_USER', 'ROLE_ADMIN', 'ROLE_SUPER_ADMIN' ],
        );

        expect(wrapper.find('form').exists()).toBe(true);
    });

    it('sends the changes, with the rest as it was loaded', async () => {
        const user = serverUser();
        const { wrapper, userId } = await mountLoadedUser(user);
        const email = faker.internet.email();
        const firstName = faker.person.firstName();
        await fieldByLabel(wrapper, 'Email').setValue(email);
        await fieldByLabel(wrapper, 'First name').setValue(firstName);
        await fieldByLabel(wrapper, 'Role').setValue('ROLE_ADMIN');

        await submitForm(wrapper);

        expect(updateUser()).toHaveBeenCalledWith({
            user: {
                userId,
                email,
                role: 'ROLE_ADMIN',
                firstName,
                lastName: user.lastName,
                setPassword: false,
                password: null,
                userData: { phoneNumber: formatPhone(user.userData.phoneNumber) },
            },
        });
    });

    it('sends a new password when it\'s changed', async () => {
        const { wrapper, userId, user } = await mountLoadedUser();
        const password = faker.internet.password({ length: 20 });
        await fieldByLabel(wrapper, 'Change password').setValue(true);
        await fieldByLabel(wrapper, 'Password').setValue(password);

        await submitForm(wrapper);

        expect(updateUser()).toHaveBeenCalledWith({
            user: expect.objectContaining({ userId, email: user.email, setPassword: true, password }),
        });
    });

    it('saves its own email without saying it\'s been used', async () => {
        const { wrapper, userId } = await mountLoadedUser();
        apolloClient.query.mockResolvedValue({ data: { Users: [ { userId } ] } });

        await submitForm(wrapper);

        expect(updateUser()).toHaveBeenCalledOnce();
        expect(wrapper.text()).not.toContain('This email has already been used.');
    });

    it('says the email has been used when another user has it, & doesn\'t save', async () => {
        const { wrapper, userId } = await mountLoadedUser();
        apolloClient.query.mockResolvedValue({ data: { Users: [ { userId }, { userId: faker.string.uuid() } ] } });
        await fieldByLabel(wrapper, 'Email').setValue(faker.internet.email());

        await submitForm(wrapper);

        expect(updateUser()).not.toHaveBeenCalled();
        expect(wrapper.text()).toContain('This email has already been used.');
    });

    it('doesn\'t save when a required field is missing', async () => {
        const { wrapper } = await mountLoadedUser();
        await fieldByLabel(wrapper, 'First name').setValue('');

        await submitForm(wrapper);

        expect(updateUser()).not.toHaveBeenCalled();
        expect(window.scrollTo).toHaveBeenCalled();
    });

    it('says the password isn\'t allowed when the server rejects it, then saves once it\'s changed', async () => {
        const { wrapper, router, userId } = await mountLoadedUser();
        await fieldByLabel(wrapper, 'Change password').setValue(true);
        await fieldByLabel(wrapper, 'Password').setValue(faker.internet.password({ length: 20 }));
        updateUser().mockRejectedValueOnce(graphQlError('Password not allowed', 'PASSWORD_NOT_ALLOWED'));

        await submitForm(wrapper);

        expect(normalizedText(wrapper)).toContain('Please choose a different password.');
        expect(alert).not.toHaveBeenCalled();
        expect(router.currentRoute.value.name).toBe('admin-user-edit');

        const password = faker.internet.password({ length: 20 });
        await fieldByLabel(wrapper, 'Password').setValue(password);
        await submitForm(wrapper);

        expect(updateUser()).toHaveBeenLastCalledWith({
            user: expect.objectContaining({ userId, setPassword: true, password }),
        });
    });

    it('logs an unexpected failure, alerts & stays on the form so it can be tried again', async () => {
        const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
        const { wrapper, router } = await mountLoadedUser();
        updateUser().mockRejectedValueOnce(new Error('Network down'));

        await submitForm(wrapper);
        await vi.advanceTimersByTimeAsync(500);

        expect(alert).toHaveBeenCalledWith('There was a problem saving. Please try again later.');
        expect(consoleError).toHaveBeenCalled();
        expect(router.currentRoute.value.name).toBe('admin-user-edit');
        expect(wrapper.find('form').exists()).toBe(true);
    });

    it('sends the update once, however often the form\'s submitted while it saves', async () => {
        const { wrapper } = await mountLoadedUser();
        let resolve;
        updateUser().mockReturnValue(new Promise((_resolve) => {
            resolve = _resolve;
        }));

        await submitForm(wrapper);
        await submitForm(wrapper);
        resolve({});
        await flushPromises();

        expect(updateUser()).toHaveBeenCalledOnce();
    });

    it('goes back to the user\'s page once saved', async () => {
        const { wrapper, router, userId } = await mountLoadedUser();

        await submitForm(wrapper);
        await vi.advanceTimersByTimeAsync(500);

        expect(router.currentRoute.value.name).toBe('admin-user-view');
        expect(router.currentRoute.value.params.userId).toBe(userId);
    });

    it('asks before leaving with unsaved changes, & stays if the admin says no', async () => {
        const confirm = vi.fn().mockReturnValue(false);
        vi.stubGlobal('confirm', confirm);
        const { wrapper, router } = await mountLoadedUser();
        await fieldByLabel(wrapper, 'First name').setValue(faker.person.firstName());

        await router.push({ name: 'admin-user' });

        expect(confirm).toHaveBeenCalledOnce();
        expect(router.currentRoute.value.name).toBe('admin-user-edit');
    });

    it('doesn\'t ask before leaving once the user\'s saved', async () => {
        const confirm = vi.fn();
        vi.stubGlobal('confirm', confirm);
        const { wrapper, router } = await mountLoadedUser();
        await fieldByLabel(wrapper, 'First name').setValue(faker.person.firstName());

        await submitForm(wrapper);
        await vi.advanceTimersByTimeAsync(500);

        expect(confirm).not.toHaveBeenCalled();
        expect(router.currentRoute.value.name).toBe('admin-user-view');
    });
});
