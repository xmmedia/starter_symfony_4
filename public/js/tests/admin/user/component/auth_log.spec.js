import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { faker } from '@faker-js/faker';
import { createTestRouter } from '@tests/helpers/router';
import { resetApollo, resolveQuery, variablesOf } from '@tests/helpers/apollo_composable';
import AuthLog from '@/admin/user/component/auth_log.vue';
import Pagination from '@/common/pagination.vue';
import { GetUserAuthLogsQuery } from '@/admin/queries/user.query.graphql';

vi.mock('@vue/apollo-composable', async () => await import('@tests/helpers/apollo_composable'));

const entry = () => ({
    authLogId: faker.string.uuid(),
    eventType: 'LOGIN',
    user: null,
    impersonatedUser: null,
    email: null,
    ipAddress: faker.internet.ipv4(),
    parsedUserAgent: null,
    errorMessage: null,
    occurredAt: faker.date.recent().toISOString(),
});

describe('a user\'s authentication history', () => {
    beforeEach(() => resetApollo());

    it('shows 10 entries at a time', async () => {
        const userId = faker.string.uuid();
        const router = await createTestRouter([
            'admin-auth-log',
            { name: 'admin-auth-log-view', path: '/auth-log/:authLogId' },
        ]);
        const wrapper = mount(AuthLog, {
            props: { userId, email: faker.internet.email() },
            global: { plugins: [ router ], stubs: { LoadingSpinner: true, LocalTime: true } },
        });

        expect(variablesOf(GetUserAuthLogsQuery)).toEqual({ userId, offset: 0, limit: 10 });

        resolveQuery(GetUserAuthLogsQuery, {
            User: { authLogsCount: 45, authLogs: Array.from({ length: 10 }, entry) },
        });
        await flushPromises();

        expect(wrapper.text()).toContain('Showing 10 of 45 entries');

        const pagination = wrapper.findComponent(Pagination);
        expect(pagination.text()).toContain('5');
        await pagination.findAll('a, button').find((link) => '2' === link.text()).trigger('click');

        expect(variablesOf(GetUserAuthLogsQuery)).toEqual({ userId, offset: 10, limit: 10 });
    });
});
