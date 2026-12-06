import { beforeEach, describe, expect, it, vi } from 'vitest';
import { setActivePinia } from 'pinia';
import { createTestingPinia } from '@pinia/testing';
import { faker } from '@faker-js/faker';
import { useFiltersStore } from '@/admin/stores/filters';

describe('filters store', () => {
    let store;

    beforeEach(() => {
        setActivePinia(createTestingPinia({ stubActions: false, createSpy: vi.fn }));
        store = useFiltersStore();
    });

    it('stores a copy of the filters', () => {
        const filters = { q: faker.lorem.word(), role: 'ROLE_ADMIN', accountStatus: 'ACTIVE' };

        store.setUser(filters);
        // can't be the same as the first: faker's lorem words can repeat
        filters.q = faker.string.uuid();

        expect(store.user).not.toBe(filters);
        expect(store.user.role).toBe('ROLE_ADMIN');
        expect(store.user.q).not.toBe(filters.q);
    });

    it('sets each list\'s filters independently', () => {
        store.setMessengerQueue({ queueName: 'failed' });
        store.setAuthLog({ ...store.authLog, eventType: 'LOGIN' });

        expect(store.messengerQueue.queueName).toBe('failed');
        expect(store.authLog.eventType).toBe('LOGIN');
        expect(store.authLog.dateRange).toBe('LAST_24H');
        expect(store.user.role).toBe('ALL');
    });
});
