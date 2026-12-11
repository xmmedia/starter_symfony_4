import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { RouterView } from 'vue-router';
import { createTestingPinia } from '@pinia/testing';
import { faker } from '@faker-js/faker';
import AddUser from '@/admin/user/add.vue';
import FormButton from '@/common/form_button.vue';
import FormError from '@/common/form_error.vue';
import Alert from '@/common/alert.vue';
import { useRootStore } from '@/admin/stores/root';
import { apolloClient } from '@/common/apollo';
import { AdminUserAddMutation } from '@/admin/queries/user.mutation.graphql';
import { adminGlobals } from '@tests/helpers/components_dom';
import { createTestRouter } from '@tests/helpers/router';
import { buttonByText, fieldByLabel, graphQlError, normalizedText, submitForm } from '@tests/helpers/wrapper';
import { mutationOf, resetApollo } from '@tests/helpers/apollo_composable';

vi.mock('@vue/apollo-composable', async () => await import('@tests/helpers/apollo_composable'));
vi.mock('@/common/apollo', () => ({
    apolloClient: { query: vi.fn() },
}));
// the password's compromised rule checks haveibeenpwned
vi.mock('hibp', () => ({
    pwnedPassword: vi.fn().mockResolvedValue(0),
}));

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const addUser = () => mutationOf(AdminUserAddMutation);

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

// the form's routed the way the admin app routes it, so RouterView gives it the route's leave guards
const mountAddUser = async (roles = [ 'ROLE_USER', 'ROLE_ADMIN' ]) => {
    const pinia = signedInAs(roles);
    const router = await createTestRouter([ 'admin-user', { name: 'admin-user-view', path: '/user/:userId/view' } ]);
    router.addRoute({ name: 'admin-user-add', path: '/user/add', component: AddUser });
    await router.push({ name: 'admin-user-add' });

    const wrapper = mount(RouterView, {
        global: {
            plugins: [ pinia, router ],
            components: { ...adminGlobals.components, FormError, FormButton, Alert },
        },
    });

    return { router, wrapper };
};

const newUser = () => ({
    email: faker.internet.email(),
    firstName: faker.person.firstName(),
    lastName: faker.person.lastName(),
});

const fillIn = async (wrapper, { email, firstName, lastName }) => {
    await fieldByLabel(wrapper, 'Email').setValue(email);
    await fieldByLabel(wrapper, 'First name').setValue(firstName);
    await fieldByLabel(wrapper, 'Last name').setValue(lastName);
};

const roleOptions = (wrapper) => fieldByLabel(wrapper, 'Role').findAll('option').map((option) => option.element.value);

describe('AddUser', () => {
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

    it('offers the roles an admin can give, not super admin', async () => {
        const { wrapper } = await mountAddUser([ 'ROLE_USER', 'ROLE_ADMIN' ]);

        expect(roleOptions(wrapper)).toEqual([ 'ROLE_USER', 'ROLE_ADMIN' ]);
    });

    it('offers every role to a super admin', async () => {
        const { wrapper } = await mountAddUser([ 'ROLE_USER', 'ROLE_ADMIN', 'ROLE_SUPER_ADMIN' ]);

        expect(roleOptions(wrapper)).toEqual([ 'ROLE_USER', 'ROLE_ADMIN', 'ROLE_SUPER_ADMIN' ]);
    });

    it('adds a user with the defaults: an active user with no password & no invite', async () => {
        const { wrapper } = await mountAddUser();
        const user = newUser();
        await fillIn(wrapper, user);

        await submitForm(wrapper);

        expect(addUser()).toHaveBeenCalledWith({
            user: {
                ...user,
                userId: expect.stringMatching(UUID),
                role: 'ROLE_USER',
                active: true,
                setPassword: false,
                password: null,
                sendInvite: false,
                userData: { phoneNumber: null },
            },
        });
    });

    it('sends the chosen role & phone number', async () => {
        const { wrapper } = await mountAddUser();
        const user = newUser();
        await fillIn(wrapper, user);
        await fieldByLabel(wrapper, 'Role').setValue('ROLE_ADMIN');
        await fieldByLabel(wrapper, 'Phone number').setValue('780 492 8000');

        await submitForm(wrapper);

        expect(addUser()).toHaveBeenCalledWith({
            user: expect.objectContaining({
                ...user,
                role: 'ROLE_ADMIN',
                userData: { phoneNumber: '780 492 8000' },
            }),
        });
    });

    it('sends an invite to an active user without a password when asked', async () => {
        const { wrapper } = await mountAddUser();
        const user = newUser();
        await fillIn(wrapper, user);
        await fieldByLabel(wrapper, 'Send invite').setValue(true);

        await submitForm(wrapper);

        expect(addUser()).toHaveBeenCalledWith({
            user: expect.objectContaining({ ...user, setPassword: false, sendInvite: true }),
        });
    });

    it('doesn\'t send an invite once a password is set, even if it was ticked before', async () => {
        const { wrapper } = await mountAddUser();
        const user = newUser();
        const password = faker.internet.password({ length: 20 });
        await fillIn(wrapper, user);
        await fieldByLabel(wrapper, 'Send invite').setValue(true);
        await fieldByLabel(wrapper, 'Set password').setValue(true);
        await fieldByLabel(wrapper, 'Password').setValue(password);

        await submitForm(wrapper);

        expect(addUser()).toHaveBeenCalledWith({
            user: expect.objectContaining({ setPassword: true, password, sendInvite: false }),
        });
    });

    it('doesn\'t send an invite to an inactive user, even if it was ticked before', async () => {
        const { wrapper } = await mountAddUser();
        await fillIn(wrapper, newUser());
        await fieldByLabel(wrapper, 'Send invite').setValue(true);
        await fieldByLabel(wrapper, 'Active').setValue(false);

        await submitForm(wrapper);

        expect(addUser()).toHaveBeenCalledWith({
            user: expect.objectContaining({ active: false, sendInvite: false }),
        });
    });

    it('doesn\'t save when a required field is missing', async () => {
        const { wrapper } = await mountAddUser();
        await fillIn(wrapper, { ...newUser(), email: '' });

        await submitForm(wrapper);

        expect(addUser()).not.toHaveBeenCalled();
        expect(normalizedText(wrapper)).toContain('An email is required.');
        expect(window.scrollTo).toHaveBeenCalled();
    });

    it('says the email has been used when another user has it, & doesn\'t save', async () => {
        const { wrapper } = await mountAddUser();
        apolloClient.query.mockResolvedValue({ data: { Users: [ { userId: faker.string.uuid() } ] } });
        await fillIn(wrapper, newUser());

        await submitForm(wrapper);

        expect(apolloClient.query).toHaveBeenCalledWith(expect.objectContaining({
            variables: { filters: { emailExact: expect.any(String) } },
        }));
        expect(addUser()).not.toHaveBeenCalled();
        expect(wrapper.text()).toContain('This email has already been used.');
    });

    it('says the password isn\'t allowed when the server rejects it, then saves once it\'s changed', async () => {
        const { wrapper, router } = await mountAddUser();
        const user = newUser();
        await fillIn(wrapper, user);
        await fieldByLabel(wrapper, 'Set password').setValue(true);
        await fieldByLabel(wrapper, 'Password').setValue(faker.internet.password({ length: 20 }));
        addUser().mockRejectedValueOnce(graphQlError('Password not allowed', 'PASSWORD_NOT_ALLOWED'));

        await submitForm(wrapper);

        expect(normalizedText(wrapper)).toContain('Please choose a different password.');
        expect(alert).not.toHaveBeenCalled();
        expect(router.currentRoute.value.name).toBe('admin-user-add');

        const password = faker.internet.password({ length: 20 });
        await fieldByLabel(wrapper, 'Password').setValue(password);
        await submitForm(wrapper);

        expect(addUser()).toHaveBeenLastCalledWith({
            user: expect.objectContaining({ ...user, setPassword: true, password }),
        });
    });

    it('logs an unexpected failure, alerts & stays on the form so it can be tried again', async () => {
        const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
        const { wrapper, router } = await mountAddUser();
        await fillIn(wrapper, newUser());
        addUser().mockRejectedValueOnce(new Error('Network down'));

        await submitForm(wrapper);
        await vi.advanceTimersByTimeAsync(500);

        expect(alert).toHaveBeenCalledWith('There was a problem saving. Please try again later.');
        expect(consoleError).toHaveBeenCalled();
        expect(router.currentRoute.value.name).toBe('admin-user-add');
        expect(buttonByText(wrapper, 'Add User').attributes('disabled')).toBeUndefined();
    });

    it('sends the user once, however often the form\'s submitted while it saves', async () => {
        const { wrapper } = await mountAddUser();
        await fillIn(wrapper, newUser());
        let resolve;
        addUser().mockReturnValue(new Promise((_resolve) => {
            resolve = _resolve;
        }));

        await submitForm(wrapper);
        await submitForm(wrapper);
        resolve({});
        await flushPromises();

        expect(addUser()).toHaveBeenCalledOnce();
    });

    it('goes to the new user\'s page, with the ID it was added with, once saved', async () => {
        const { wrapper, router } = await mountAddUser();
        await fillIn(wrapper, newUser());

        await submitForm(wrapper);
        const { userId } = addUser().mock.calls[0][0].user;
        await vi.advanceTimersByTimeAsync(500);

        expect(router.currentRoute.value.name).toBe('admin-user-view');
        expect(router.currentRoute.value.params.userId).toBe(userId);
    });

    it('asks before leaving with unsaved changes, & stays if the admin says no', async () => {
        const confirm = vi.fn().mockReturnValue(false);
        vi.stubGlobal('confirm', confirm);
        const { wrapper, router } = await mountAddUser();
        await fillIn(wrapper, newUser());

        await router.push({ name: 'admin-user' });

        expect(confirm).toHaveBeenCalledOnce();
        expect(router.currentRoute.value.name).toBe('admin-user-add');
    });

    it('leaves without saving when the admin confirms', async () => {
        vi.stubGlobal('confirm', vi.fn().mockReturnValue(true));
        const { wrapper, router } = await mountAddUser();
        await fillIn(wrapper, newUser());

        await router.push({ name: 'admin-user' });

        expect(router.currentRoute.value.name).toBe('admin-user');
        expect(addUser()).not.toHaveBeenCalled();
    });

    it('doesn\'t ask before leaving once the user\'s saved', async () => {
        const confirm = vi.fn();
        vi.stubGlobal('confirm', confirm);
        const { wrapper, router } = await mountAddUser();
        await fillIn(wrapper, newUser());

        await submitForm(wrapper);
        await vi.advanceTimersByTimeAsync(500);

        expect(confirm).not.toHaveBeenCalled();
        expect(router.currentRoute.value.name).toBe('admin-user-view');
    });
});
