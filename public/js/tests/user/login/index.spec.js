import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { createHead } from '@unhead/vue/client';
import { setActivePinia } from 'pinia';
import { createTestingPinia } from '@pinia/testing';
import { faker } from '@faker-js/faker';
import Login from '@/user/login/index.vue';
import Alert from '@/common/alert.vue';
import FormButton from '@/common/form_button.vue';
import FormError from '@/common/form_error.vue';
import LoadingSpinner from '@/common/loading_spinner.vue';
import PublicIcon from '@/common/public_icon.vue';
import { AuthLast } from '@/user/queries/auth.query.graphql';
import { UserLoginLink } from '@/user/queries/user.mutation.graphql';
import { createTestRouter, routeGlobals } from '@tests/helpers/router';
import { buttonByText, fieldByLabel, normalizedText, submitForm } from '@tests/helpers/wrapper';
import {
    mutationOf,
    resetApollo,
    resolveQuery,
} from '@tests/helpers/apollo_composable';

vi.mock('@vue/apollo-composable', async () => await import('@tests/helpers/apollo_composable'));

const components = { Alert, FormButton, FormError, LoadingSpinner, PublicIcon };
const sendLoginLink = () => mutationOf(UserLoginLink);

let router;
const mountLogin = () => mount(Login, {
    global: { ...routeGlobals(router), plugins: [ router, createHead() ], components },
});

// the signed in step: the email's sent with the password, & the form posts back to this page
const enterEmail = async (wrapper, email) => {
    await wrapper.get('#inputEmail').setValue(email);
    await submitForm(wrapper);
};

describe('Login', () => {
    beforeAll(() => {
        // jsdom doesn't scroll
        Element.prototype.scrollIntoView = vi.fn();
    });

    afterAll(() => {
        delete Element.prototype.scrollIntoView;
    });

    beforeEach(async () => {
        setActivePinia(createTestingPinia({ stubActions: false, createSpy: vi.fn }));
        resetApollo();
        vi.stubGlobal('alert', vi.fn());
        router = await createTestRouter([ 'login', { name: 'user-recover-initiate', path: '/recover/initiate' } ]);
    });

    it('doesn\'t continue until an email\'s entered', async () => {
        const wrapper = mountLogin();
        const email = faker.internet.email();

        expect(buttonByText(wrapper, 'Continue').element.disabled).toBe(true);

        await wrapper.get('#inputEmail').setValue(email);

        expect(buttonByText(wrapper, 'Continue').element.disabled).toBe(false);
    });

    it('asks for the password for the email entered, posting it back with the CSRF token', async () => {
        const wrapper = mountLogin();
        const email = faker.internet.email();

        await enterEmail(wrapper, email);

        expect(normalizedText(wrapper)).toContain(`Sign in with ${email}`);
        expect(wrapper.get('input[name="_username"]').element.value).toBe(email);
        expect(fieldByLabel(wrapper, 'Password').attributes('name')).toBe('_password');

        const csrfToken = wrapper.get('input[name="_csrf_token"]').element.value;
        expect(document.cookie).toContain(`csrf-token_${csrfToken}=csrf-token`);
    });

    it('goes straight to the password for the last email signed in with', async () => {
        const wrapper = mountLogin();
        const email = faker.internet.email();

        resolveQuery(AuthLast, { AuthLast: { email, error: null } });
        await flushPromises();

        expect(normalizedText(wrapper)).toContain(`Sign in with ${email}`);
    });

    it('shows why the last sign in failed', async () => {
        const wrapper = mountLogin();
        const error = faker.lorem.sentence();

        resolveQuery(AuthLast, { AuthLast: { email: null, error } });
        await flushPromises();

        expect(normalizedText(wrapper)).toContain(error);
        expect(wrapper.find('#inputEmail').exists()).toBe(true);
    });

    it('goes to the password for an email given in the link', async () => {
        const email = faker.internet.email();
        await router.push({ name: 'login', query: { email } });
        const wrapper = mountLogin();
        await flushPromises();

        expect(normalizedText(wrapper)).toContain(`Sign in with ${email}`);
    });

    it('links forgotten passwords to the reset page, with the email', async () => {
        const wrapper = mountLogin();
        const email = faker.internet.email();
        await enterEmail(wrapper, email);

        const href = new URL(wrapper.get('a[href^="/recover/initiate"]').attributes('href'), 'http://localhost');

        expect(href.pathname).toBe('/recover/initiate');
        expect(href.searchParams.get('email')).toBe(email);
    });

    it('can go back to change the email', async () => {
        const wrapper = mountLogin();

        await enterEmail(wrapper, faker.internet.email());
        await wrapper.get('button[title="Change email"]').trigger('click');

        expect(wrapper.find('#inputEmail').exists()).toBe(true);
        expect(wrapper.find('input[name="_csrf_token"]').exists()).toBe(false);
    });

    it('emails a magic link to the address & says so', async () => {
        const wrapper = mountLogin();
        const email = faker.internet.email();
        await enterEmail(wrapper, email);

        await buttonByText(wrapper, 'Sign in with a link instead').trigger('click');
        await flushPromises();

        expect(sendLoginLink()).toHaveBeenCalledWith({ email });
        expect(wrapper.text()).toContain('A magic link has been sent to your email.');
    });

    it('sends the magic link once, even when clicked again while sending', async () => {
        let resolve;
        sendLoginLink().mockReturnValue(new Promise((_resolve) => {
            resolve = _resolve;
        }));
        const wrapper = mountLogin();
        await enterEmail(wrapper, faker.internet.email());
        const button = buttonByText(wrapper, 'Sign in with a link instead');

        await button.trigger('click');
        await button.trigger('click');
        resolve({});
        await flushPromises();

        expect(sendLoginLink()).toHaveBeenCalledOnce();
    });

    it('says the magic link couldn\'t be sent, & logs it', async () => {
        const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
        sendLoginLink().mockRejectedValue(new Error('Network down'));
        const wrapper = mountLogin();
        await enterEmail(wrapper, faker.internet.email());

        await buttonByText(wrapper, 'Sign in with a link instead').trigger('click');
        await flushPromises();

        expect(alert).toHaveBeenCalledWith(expect.stringContaining('There was a problem sending the magic link.'));
        expect(consoleError).toHaveBeenCalled();
        // so they can sign in with their password instead, as the alert says
        expect(wrapper.find('#inputPassword').exists()).toBe(true);
    });
});
