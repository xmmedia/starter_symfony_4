import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { setActivePinia } from 'pinia';
import { createTestingPinia } from '@pinia/testing';
import { faker } from '@faker-js/faker';
import Profile from '@/user/profile_edit/profile.vue';
import Alert from '@/common/alert.vue';
import FormButton from '@/common/form_button.vue';
import FormError from '@/common/form_error.vue';
import LoadingSpinner from '@/common/loading_spinner.vue';
import PublicIcon from '@/common/public_icon.vue';
import { apolloClient } from '@/common/apollo';
import { UserUpdateProfile } from '@/user/queries/user.mutation.graphql';
import { useRootStore } from '@/user/stores/root';
import { createTestRouter, routeGlobals } from '@tests/helpers/router';
import {
    buttonByText,
    fieldByLabel,
    graphQlError,
    normalizedText,
    submitForm,
    userGraphQlError,
} from '@tests/helpers/wrapper';
import { mutationOf, resetApollo } from '@tests/helpers/apollo_composable';

vi.mock('@vue/apollo-composable', async () => await import('@tests/helpers/apollo_composable'));
vi.mock('@/common/apollo', () => ({
    apolloClient: { query: vi.fn() },
}));

const components = { Alert, FormButton, FormError, LoadingSpinner, PublicIcon };
const updateProfile = () => mutationOf(UserUpdateProfile);

let router;
let user;
// the form's filled in once mounted, so wait for that to render
const mountProfile = async () => {
    const wrapper = mount(Profile, { global: { ...routeGlobals(router), components } });
    await flushPromises();

    return wrapper;
};

describe('Edit profile', () => {
    afterEach(() => {
        vi.useRealTimers();
    });

    beforeEach(async () => {
        setActivePinia(createTestingPinia({ stubActions: false, createSpy: vi.fn }));
        user = {
            userId: faker.string.uuid(),
            email: faker.internet.email(),
            firstName: faker.person.firstName(),
            lastName: faker.person.lastName(),
            roles: [ 'ROLE_USER' ],
            userData: { phoneNumber: { phoneNumber: '+17804921234', extension: null } },
        };
        const rootStore = useRootStore();
        rootStore.updateUser(user);
        rootStore.ready();
        resetApollo();
        // the email's unique: the server says it is, unless a test says otherwise
        apolloClient.query.mockResolvedValue({ data: { UserEmailUnique: { unique: true } } });
        vi.stubGlobal('alert', vi.fn());
        vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
        router = await createTestRouter([
            'login',
            { name: 'user-recover-initiate', path: '/recover/initiate' },
            { name: 'user-profile-edit', path: '/profile/edit' },
            { name: 'user-profile-edit-password', path: '/profile/password' },
        ]);
        await router.push({ name: 'user-profile-edit' });
    });

    it('shows the signed in user\'s details', async () => {
        const wrapper = await mountProfile();

        expect(fieldByLabel(wrapper, 'Email address').element.value).toBe(user.email);
        expect(fieldByLabel(wrapper, 'First name').element.value).toBe(user.firstName);
        expect(fieldByLabel(wrapper, 'Last name').element.value).toBe(user.lastName);
        expect(fieldByLabel(wrapper, 'Phone number').element.value).toBe('(780) 492-1234');
    });

    it('saves the changed details & says so', async () => {
        const wrapper = await mountProfile();
        const firstName = faker.person.firstName();
        const lastName = faker.person.lastName();
        const email = faker.internet.email();

        await fieldByLabel(wrapper, 'Email address').setValue(email);
        await fieldByLabel(wrapper, 'First name').setValue(firstName);
        await fieldByLabel(wrapper, 'Last name').setValue(lastName);
        await submitForm(wrapper);

        expect(updateProfile()).toHaveBeenCalledWith({ user: {
            email,
            firstName,
            lastName,
            userData: { phoneNumber: '(780) 492-1234' },
        } });
        expect(normalizedText(wrapper)).toContain('Saved');
        expect(useRootStore().user.email).toBe(email);
        expect(useRootStore().user.name).toBe(`${firstName} ${lastName}`);
    });

    it('resets the form to the saved details', async () => {
        const wrapper = await mountProfile();
        const firstName = faker.person.firstName();

        await fieldByLabel(wrapper, 'First name').setValue(firstName);
        await buttonByText(wrapper, 'Reset').trigger('click');

        expect(fieldByLabel(wrapper, 'First name').element.value).toBe(user.firstName);
    });

    it('doesn\'t save a first name that\'s too short', async () => {
        const wrapper = await mountProfile();

        await fieldByLabel(wrapper, 'First name').setValue(faker.string.alpha(1));
        await submitForm(wrapper);

        expect(updateProfile()).not.toHaveBeenCalled();
        expect(normalizedText(wrapper)).toContain('Please fix the errors below and try again.');
    });

    it('doesn\'t save an email another user has', async () => {
        apolloClient.query.mockResolvedValue({ data: { UserEmailUnique: { unique: false } } });
        const wrapper = await mountProfile();

        await fieldByLabel(wrapper, 'Email address').setValue(faker.internet.email());
        await submitForm(wrapper);

        expect(updateProfile()).not.toHaveBeenCalled();
        expect(normalizedText(wrapper)).toContain('This email has already been used.');
    });

    it('shows why a save was refused, without logging it', async () => {
        const consoleError = vi.spyOn(console, 'error');
        const reason = faker.lorem.sentence();
        updateProfile().mockRejectedValue(userGraphQlError(reason));
        const wrapper = await mountProfile();

        await submitForm(wrapper);

        expect(alert).toHaveBeenCalledWith(reason);
        expect(consoleError).not.toHaveBeenCalled();
    });

    it('logs a failed save & says so, keeping the changes', async () => {
        const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
        updateProfile().mockRejectedValue(graphQlError('Failed'));
        const wrapper = await mountProfile();
        const firstName = faker.person.firstName();

        await fieldByLabel(wrapper, 'First name').setValue(firstName);
        await submitForm(wrapper);

        expect(alert).toHaveBeenCalledWith('There was a problem saving your profile. Please try again later.');
        expect(consoleError).toHaveBeenCalled();
        expect(fieldByLabel(wrapper, 'First name').element.value).toBe(firstName);
        expect(useRootStore().user.firstName).toBe(user.firstName);
    });

    it('saves once, even when submitted again while saving', async () => {
        let resolve;
        updateProfile().mockReturnValue(new Promise((_resolve) => {
            resolve = _resolve;
        }));
        const wrapper = await mountProfile();

        await fieldByLabel(wrapper, 'First name').setValue(faker.person.firstName());
        await submitForm(wrapper);
        await submitForm(wrapper);
        resolve({});
        await flushPromises();

        expect(updateProfile()).toHaveBeenCalledOnce();
    });
});
