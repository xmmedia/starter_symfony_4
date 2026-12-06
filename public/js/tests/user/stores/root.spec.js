import { beforeEach, describe, expect, it, vi } from 'vitest';
import { setActivePinia } from 'pinia';
import { createTestingPinia } from '@pinia/testing';
import { faker } from '@faker-js/faker';
import { useRootStore } from '@/user/stores/root';

describe('user root store', () => {
    let store;

    beforeEach(() => {
        setActivePinia(createTestingPinia({ stubActions: false, createSpy: vi.fn }));
        store = useRootStore();
    });

    it('is logged in once ready with a user', () => {
        store.updateUser({ userId: faker.string.uuid(), roles: [ 'ROLE_USER' ] });

        expect(store.loggedIn).toBe(false);

        store.ready();

        expect(store.loggedIn).toBe(true);
        expect(store.hasRole('ROLE_USER')).toBe(true);
        expect(store.hasRole('ROLE_ADMIN')).toBe(false);
    });

    it('sets the user entry point\'s integrity hash', () => {
        const hash = faker.string.alphanumeric(64);

        store.setIntegrityHash({ entrypoint: 'user', hash });

        expect(store.entrypointIntegrityHashes.user).toBe(hash);
    });
});
