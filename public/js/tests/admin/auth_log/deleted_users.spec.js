import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia } from 'pinia';
import { flushPromises, mount } from '@vue/test-utils';
import { faker } from '@faker-js/faker';
import { createTestRouter } from '@tests/helpers/router';
import { resetApollo, resolveQuery } from '@tests/helpers/apollo_composable';
import AuthLogList from '@/admin/auth_log/list.vue';
import AuthLogView from '@/admin/auth_log/view.vue';
import UserAuthLog from '@/admin/user/component/auth_log.vue';
import { GetAuthLogQuery, GetAuthLogsQuery, GetAuthLogsCountQuery } from '@/admin/queries/auth_log.query.graphql';
import { GetUserAuthLogsQuery } from '@/admin/queries/user.query.graphql';

vi.mock('@vue/apollo-composable', async () => await import('@tests/helpers/apollo_composable'));

const user = () => ({ userId: faker.string.uuid(), email: faker.internet.email() });
const entry = (data) => ({
    authLogId: faker.string.uuid(),
    eventType: 'IMPERSONATION_STARTED',
    user: null,
    impersonatedUser: null,
    email: null,
    ipAddress: faker.internet.ipv4(),
    parsedUserAgent: null,
    errorMessage: null,
    occurredAt: faker.date.recent().toISOString(),
    ...data,
});

const mountWith = async (component, props = {}) => {
    const router = await createTestRouter([
        'admin-auth-log',
        { name: 'admin-auth-log-view', path: '/auth-log/:authLogId' },
        { name: 'admin-user-view', path: '/user/:userId' },
    ]);

    return mount(component, {
        props,
        global: {
            plugins: [ router, createPinia() ],
            stubs: { teleport: true, FilterForm: true, LoadingSpinner: true, LocalTime: true },
        },
    });
};

beforeEach(() => resetApollo());

describe('the auth log list', () => {
    const mountList = async (data) => {
        const wrapper = await mountWith(AuthLogList);
        resolveQuery(GetAuthLogsCountQuery, { AuthLogsCount: 1 });
        resolveQuery(GetAuthLogsQuery, { AuthLogs: [ entry(data) ] });
        await flushPromises();

        return wrapper;
    };

    it('shows the entry\'s email for a login', async () => {
        const email = faker.internet.email();
        const wrapper = await mountList({ eventType: 'LOGIN', email });

        expect(wrapper.text()).toContain(email);
        expect(wrapper.text()).not.toContain('Deleted user');
        expect(wrapper.find('a[href^="/user/"]').exists()).toBe(false);
    });

    it('shows a deleted admin as deleted, with the impersonated user\'s email only after the arrow', async () => {
        const impersonatedUser = user();
        const wrapper = await mountList({ impersonatedUser, email: impersonatedUser.email });

        expect(wrapper.text()).toMatch(new RegExp(`Deleted user\\s*→\\s*${RegExp.escape(impersonatedUser.email)}`));
        expect(wrapper.get('a[href^="/user/"]').text()).toBe(impersonatedUser.email);
    });

    it('shows the email of a deleted impersonated user', async () => {
        const email = faker.internet.email();
        const admin = user();
        const wrapper = await mountList({ user: admin, email });

        expect(wrapper.text()).toMatch(new RegExp(`${RegExp.escape(admin.email)}\\s*→\\s*${RegExp.escape(email)}`));
    });
});

describe('the auth log view', () => {
    it('shows both users as deleted', async () => {
        const wrapper = await mountWith(AuthLogView, { authLogId: faker.string.uuid() });
        resolveQuery(GetAuthLogQuery, { AuthLog: entry({ eventType: 'IMPERSONATION_ENDED' }) });
        await flushPromises();

        expect(wrapper.text().match(/Deleted user/g)).toHaveLength(2);
    });
});

describe('a user\'s authentication history', () => {
    const mountHistory = async (viewed, data) => {
        const wrapper = await mountWith(UserAuthLog, viewed);
        resolveQuery(GetUserAuthLogsQuery, { User: { authLogsCount: 1, authLogs: [ entry(data) ] } });
        await flushPromises();

        return wrapper;
    };

    it('shows they were impersonated by a deleted user', async () => {
        const viewed = user();
        const wrapper = await mountHistory(viewed, { impersonatedUser: viewed, email: viewed.email });

        expect(wrapper.text()).toMatch(/by\s+a deleted user/);
    });

    it('shows they impersonated a deleted user', async () => {
        const viewed = user();
        const wrapper = await mountHistory(viewed, { user: viewed, eventType: 'IMPERSONATION_ENDED' });

        expect(wrapper.text()).toContain('→ Deleted user');
    });
});
