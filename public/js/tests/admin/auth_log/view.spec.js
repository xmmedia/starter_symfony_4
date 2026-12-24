import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { faker } from '@faker-js/faker';
import AuthLogView from '@/admin/auth_log/view.vue';
import Copy from '@/common/copy.vue';
import LocalTime from '@/common/local_time.vue';
import { GetAuthLogQuery } from '@/admin/queries/auth_log.query.graphql';
import { adminGlobals } from '@tests/helpers/components_dom';
import { createTestRouter } from '@tests/helpers/router';
import { normalizedText } from '@tests/helpers/wrapper';
import { rejectQuery, resetApollo, resolveQuery, variablesOf } from '@tests/helpers/apollo_composable';

vi.mock('@vue/apollo-composable', async () => await import('@tests/helpers/apollo_composable'));

const user = () => ({ userId: faker.string.uuid(), email: faker.internet.email() });
const entry = (overrides = {}) => ({
    eventType: 'LOGIN',
    user: null,
    impersonatedUser: null,
    email: null,
    ipAddress: faker.internet.ipv4(),
    userAgent: null,
    parsedUserAgent: null,
    route: null,
    errorMessage: null,
    occurredAt: faker.date.recent().toISOString(),
    ...overrides,
});

// entries with a deleted user are in deleted_users.spec.js
describe('the auth log view', () => {
    const mountView = async (authLog) => {
        const wrapper = mount(AuthLogView, {
            props: { authLogId: faker.string.uuid() },
            global: {
                plugins: [ await createTestRouter([
                    'admin-auth-log',
                    { name: 'admin-user-view', path: '/user/:userId' },
                ]) ],
                components: { ...adminGlobals.components, LocalTime },
                stubs: { teleport: true },
            },
        });
        if (undefined !== authLog) {
            resolveQuery(GetAuthLogQuery, { AuthLog: authLog });
            await flushPromises();
        }

        return wrapper;
    };
    const item = (wrapper, label) => wrapper.findAll('.record_view-item')
        .find((element) => element.get('.record_view-item_label').text().startsWith(label));
    const valueOf = (wrapper, label) => normalizedText(item(wrapper, label).get('.record_view-item_value'));

    beforeEach(() => resetApollo());

    it('loads the entry', async () => {
        const wrapper = await mountView();

        expect(variablesOf(GetAuthLogQuery)).toEqual({ authLogId: wrapper.props('authLogId') });
        expect(wrapper.text()).toContain('Loading…');
    });

    it('shows a sign in', async () => {
        const authLog = entry({
            user: user(),
            userAgent: faker.internet.userAgent(),
            parsedUserAgent: { summary: 'Chrome 142 / Macintosh' },
            route: 'app_login',
        });
        const wrapper = await mountView(authLog);

        expect(wrapper.getComponent(LocalTime).props('datetime')).toBe(authLog.occurredAt);
        expect(valueOf(wrapper, 'Event')).toBe('Successful Login');
        expect(valueOf(wrapper, 'User')).toBe(authLog.user.email);
        expect(item(wrapper, 'User').get('a').attributes('href')).toBe('/user/' + authLog.user.userId);
        expect(valueOf(wrapper, 'IP Address')).toBe(authLog.ipAddress);
        expect(wrapper.getComponent(Copy).props('text')).toBe(authLog.ipAddress);
        expect(valueOf(wrapper, 'User Agent')).toBe('Chrome 142 / Macintosh ' + authLog.userAgent);
        expect(valueOf(wrapper, 'Route')).toBe('app_login');
        expect(valueOf(wrapper, 'Error')).toBe('–');
        expect(item(wrapper, 'Impersonated User')).toBeUndefined();
    });

    it('shows a failed sign in\'s email & error', async () => {
        const authLog = entry({
            eventType: 'LOGIN_FAILED',
            email: faker.internet.email(),
            errorMessage: 'Invalid credentials.',
        });
        const wrapper = await mountView(authLog);

        expect(valueOf(wrapper, 'Event')).toBe('Failed Login');
        expect(valueOf(wrapper, 'User')).toBe(authLog.email);
        expect(valueOf(wrapper, 'Error')).toBe('Invalid credentials.');
    });

    it('shows dashes for what it doesn\'t have', async () => {
        const wrapper = await mountView(entry({ eventType: 'LOGIN_FAILED' }));

        expect(valueOf(wrapper, 'User')).toBe('–');
        expect(valueOf(wrapper, 'User Agent')).toBe('–');
        expect(item(wrapper, 'Route')).toBeUndefined();
    });

    it('links to both users for an impersonation', async () => {
        const authLog = entry({ eventType: 'IMPERSONATION_STARTED', user: user(), impersonatedUser: user() });
        const wrapper = await mountView(authLog);

        expect(valueOf(wrapper, 'Event')).toBe('Impersonation Started');
        expect(item(wrapper, 'User').get('a').attributes('href')).toBe('/user/' + authLog.user.userId);
        expect(valueOf(wrapper, 'Impersonated User')).toBe(authLog.impersonatedUser.email);
        expect(item(wrapper, 'Impersonated User').get('a').attributes('href'))
            .toBe('/user/' + authLog.impersonatedUser.userId);
    });

    it('shows the type of an event it doesn\'t know', async () => {
        const wrapper = await mountView(entry({ eventType: 'SOMETHING_NEW' }));

        expect(valueOf(wrapper, 'Event')).toBe('SOMETHING_NEW');
    });

    it('says when the entry isn\'t found', async () => {
        const wrapper = await mountView(null);

        expect(wrapper.text()).toContain('The record could not be found.');
    });

    it('says when the entry can\'t be loaded & logs it', async () => {
        const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
        const wrapper = await mountView();
        rejectQuery(GetAuthLogQuery);
        await flushPromises();

        expect(wrapper.text()).toContain('There was a problem loading this record.');
        expect(consoleError).toHaveBeenCalled();
    });
});
