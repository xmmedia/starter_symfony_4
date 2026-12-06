import { beforeEach, describe, expect, it, vi } from 'vitest';
import { setActivePinia } from 'pinia';
import { createTestingPinia } from '@pinia/testing';
import { faker } from '@faker-js/faker';
import { useRootStore } from '@/admin/stores/root';

const fakeUser = (roles = [ 'ROLE_USER' ]) => ({
    userId: faker.string.uuid(),
    email: faker.internet.email(),
    firstName: faker.person.firstName(),
    lastName: faker.person.lastName(),
    roles,
});

describe('admin root store', () => {
    let store;

    beforeEach(() => {
        setActivePinia(createTestingPinia({ stubActions: false, createSpy: vi.fn }));
        store = useRootStore();
    });

    it('isn\'t logged in until ready', () => {
        store.updateUser(fakeUser());

        expect(store.loggedIn).toBe(false);

        store.ready();

        expect(store.loggedIn).toBe(true);
    });

    it('isn\'t logged in without a user', () => {
        store.ready();

        expect(store.loggedIn).toBe(false);
    });

    it('gives every logged in user ROLE_USER', () => {
        store.updateUser(fakeUser(null));
        store.ready();

        expect(store.hasRole('ROLE_USER')).toBe(true);
        expect(store.hasRole('ROLE_ADMIN')).toBe(false);
    });

    it('checks the user\'s roles', () => {
        store.updateUser(fakeUser([ 'ROLE_USER', 'ROLE_ADMIN' ]));
        store.ready();

        expect(store.hasRole('ROLE_ADMIN')).toBe(true);
        expect(store.hasRole('ROLE_SUPER_ADMIN')).toBe(false);
    });

    it('has no roles when not logged in', () => {
        expect(store.hasRole('ROLE_USER')).toBe(false);
    });

    it('merges user updates', () => {
        const user = fakeUser();
        const firstName = faker.person.firstName();

        store.updateUser(user);
        store.updateUser({ firstName });

        expect(store.user).toEqual({ ...user, firstName });
    });

    it('formats the phone number', () => {
        store.updateUser({ ...fakeUser(), phoneNumber: { phoneNumber: '+17805551234' } });

        expect(store.user.phoneNumber).toBe('(780) 555-1234');
    });

    it('sets the integrity hash only once', () => {
        const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
        const hash = faker.string.alphanumeric(64);

        store.setIntegrityHash({ entrypoint: 'admin', hash });
        store.setIntegrityHash({ entrypoint: 'admin', hash: faker.string.alphanumeric(64) });

        expect(store.entrypointIntegrityHashes.admin).toBe(hash);
        expect(spy).toHaveBeenCalledOnce();
    });

    describe('canEditUser', () => {
        it.each([
            [ 'a user', [ 'ROLE_USER' ] ],
            [ 'an admin', [ 'ROLE_USER', 'ROLE_ADMIN' ] ],
        ])('lets an admin edit %s', (label, roles) => {
            store.updateUser(fakeUser([ 'ROLE_USER', 'ROLE_ADMIN' ]));
            store.ready();

            expect(store.canEditUser(fakeUser(roles))).toBe(true);
        });

        it('doesn\'t let an admin edit a super admin', () => {
            store.updateUser(fakeUser([ 'ROLE_USER', 'ROLE_ADMIN' ]));
            store.ready();

            expect(store.canEditUser(fakeUser([ 'ROLE_USER', 'ROLE_SUPER_ADMIN' ]))).toBe(false);
        });

        it('lets a super admin edit a super admin', () => {
            store.updateUser(fakeUser([ 'ROLE_USER', 'ROLE_ADMIN', 'ROLE_SUPER_ADMIN' ]));
            store.ready();

            expect(store.canEditUser(fakeUser([ 'ROLE_USER', 'ROLE_SUPER_ADMIN' ]))).toBe(true);
        });

        it('can\'t edit anyone when not logged in', () => {
            expect(store.canEditUser(fakeUser([ 'ROLE_USER' ]))).toBe(false);
        });
    });
});
