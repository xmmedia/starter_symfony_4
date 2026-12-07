import { describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import { faker } from '@faker-js/faker';
import { useForm } from '@/admin/user/form';
import { readyState, setUpForm } from '@tests/helpers/form';

vi.mock('@/common/apollo', () => ({
    apolloClient: { query: vi.fn() },
}));
// the password's compromised rule checks haveibeenpwned
vi.mock('hibp', () => ({
    pwnedPassword: vi.fn().mockResolvedValue(0),
}));

describe('admin user form', () => {
    it('starts with a new user', () => {
        const { user, edited } = setUpForm(useForm, readyState(), null);

        expect(user.value.role).toBe('ROLE_USER');
        expect(user.value.active).toBe(true);
        expect(user.value.setPassword).toBe(false);
        expect(edited.value).toBe(false);
    });

    it('requires the password only when setting it', async () => {
        const { user, v$ } = setUpForm(useForm, readyState(), null);
        // the password rules are lazy: they don't run until it's touched
        v$.value.user.password.$touch();
        await nextTick();

        expect(v$.value.user.password.required.$invalid).toBe(false);

        user.value.setPassword = true;
        await nextTick();

        expect(v$.value.user.password.required.$invalid).toBe(true);
    });

    it('is edited once the user changes while ready', () => {
        const { user, edited } = setUpForm(useForm, readyState(), null);

        user.value.firstName = faker.person.firstName();

        expect(edited.value).toBe(true);
    });

    it('isn\'t edited by changes while loading', () => {
        const { user, edited } = setUpForm(useForm, readyState('loading'), null);

        user.value.firstName = faker.person.firstName();

        expect(edited.value).toBe(false);
    });

    it('rejects a password the server didn\'t allow', async () => {
        const { user, v$, rejectPassword } = setUpForm(useForm, readyState(), null);
        const password = faker.internet.password({ length: 20 });
        user.value.setPassword = true;
        user.value.password = password;
        v$.value.user.password.$touch();
        await nextTick();

        expect(v$.value.user.password.allowed.$invalid).toBe(false);

        rejectPassword(password);
        await nextTick();

        expect(v$.value.user.password.allowed.$invalid).toBe(true);

        user.value.password = faker.internet.password({ length: 20 });
        await nextTick();

        expect(v$.value.user.password.allowed.$invalid).toBe(false);
    });
});
