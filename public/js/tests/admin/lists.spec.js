import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestingPinia } from '@pinia/testing';
import { flushPromises, mount } from '@vue/test-utils';
import { faker } from '@faker-js/faker';
import AuthLogList from '@/admin/auth_log/list.vue';
import MessengerQueueList from '@/admin/messenger_queue/list.vue';
import UserList from '@/admin/user/list.vue';
import Copy from '@/common/copy.vue';
import LocalTime from '@/common/local_time.vue';
import { parseQuery, stringifyQuery } from '@/common/router_helpers';
import { GetAuthLogsQuery, GetAuthLogsCountQuery } from '@/admin/queries/auth_log.query.graphql';
import {
    GetMessengerQueueMessagesQuery,
    GetMessengerQueueMessageCountQuery,
} from '@/admin/queries/messenger_queue_message.query.graphql';
import { GetUsersQuery, GetUserCountQuery } from '@/admin/queries/user.query.graphql';
import { adminGlobals } from '@tests/helpers/components_dom';
import { createTestRouter } from '@tests/helpers/router';
import { buttonByText, fieldByLabel, normalizedText } from '@tests/helpers/wrapper';
import {
    refetchOf,
    rejectQuery,
    resetApollo,
    resolveQuery,
    variablesOf,
} from '@tests/helpers/apollo_composable';

vi.mock('@vue/apollo-composable', async () => await import('@tests/helpers/apollo_composable'));

const serverUser = (overrides = {}) => ({
    userId: faker.string.uuid(),
    email: faker.internet.email(),
    name: faker.person.fullName(),
    active: true,
    verified: true,
    roles: [ 'ROLE_USER' ],
    loginCount: 0,
    lastLogin: null,
    ...overrides,
});
const queueMessage = (overrides = {}) => ({
    id: faker.number.int({ min: 1, max: 10000 }),
    queueName: 'default',
    messageClass: 'App\\Message\\SendReport',
    createdAt: faker.date.past().toISOString(),
    availableAt: faker.date.past().toISOString(),
    deliveredAt: null,
    ...overrides,
});
const authLog = (overrides = {}) => ({
    authLogId: faker.string.uuid(),
    eventType: 'LOGIN',
    user: null,
    impersonatedUser: null,
    email: null,
    ipAddress: faker.internet.ipv4(),
    parsedUserAgent: null,
    errorMessage: null,
    occurredAt: faker.date.recent().toISOString(),
    ...overrides,
});

const userList = {
    routeName: 'admin-user',
    component: UserList,
    query: GetUsersQuery,
    field: 'Users',
    countQuery: GetUserCountQuery,
    countField: 'UserCount',
    item: serverUser,
    loading: 'Loading users…',
    empty: 'No users were found.',
    count: 'Showing 1 of 45 users',
    option: 'Inactive',
};
const messengerQueueList = {
    routeName: 'admin-messenger-queue',
    component: MessengerQueueList,
    query: GetMessengerQueueMessagesQuery,
    field: 'MessengerQueueMessages',
    countQuery: GetMessengerQueueMessageCountQuery,
    countField: 'MessengerQueueMessageCount',
    item: queueMessage,
    loading: 'Loading messenger queue…',
    empty: 'No queued messages found.',
    count: 'Showing 1 of 45 messages',
    option: 'Failed',
};
const authLogList = {
    routeName: 'admin-auth-log',
    component: AuthLogList,
    query: GetAuthLogsQuery,
    field: 'AuthLogs',
    countQuery: GetAuthLogsCountQuery,
    countField: 'AuthLogsCount',
    item: authLog,
    loading: 'Loading authentication log…',
    empty: 'No records found.',
    count: 'Showing 1 of 45 entries',
    option: 'Failed',
};

let router;

const mountList = async (list, { items = null, roles = [ 'ROLE_ADMIN' ], filters = {} } = {}) => {
    router = await createTestRouter([
        list.routeName,
        'admin-user-add',
        { name: 'admin-user-view', path: '/user/:userId/view' },
        { name: 'admin-user-edit', path: '/user/:userId/edit' },
        { name: 'admin-messenger-queue-view', path: '/messenger-queue/:id/view' },
        { name: 'admin-auth-log-view', path: '/auth-log/:authLogId/view' },
    ], { parseQuery, stringifyQuery });
    await router.push({ name: list.routeName, query: { filters } });

    const wrapper = mount(list.component, {
        global: {
            plugins: [ router, createTestingPinia({
                createSpy: vi.fn,
                stubActions: false,
                initialState: { rootStore: { isReady: true, user: { roles } } },
            }) ],
            components: { ...adminGlobals.components, LocalTime },
            stubs: { teleport: true },
        },
    });
    if (items) {
        resolveQuery(list.countQuery, { [list.countField]: 45 });
        resolveQuery(list.query, { [list.field]: items });
    }
    await flushPromises();

    return wrapper;
};

// each row's cells (it's rendered again as a list, for small screens)
const rows = (wrapper) => wrapper.findAll('tbody tr').map((row) => row.findAll('td'));
const rowTexts = (wrapper) => rows(wrapper).map((cells) => cells.map(normalizedText));
const linkOf = (cell) => cell.get('a').attributes('href');

beforeEach(() => resetApollo());

describe.each([ userList, messengerQueueList, authLogList ])('the $routeName list', (list) => {
    it('says it\'s loading', async () => {
        const wrapper = await mountList(list);

        expect(wrapper.text()).toContain(list.loading);
        expect(wrapper.find('table').exists()).toBe(false);
    });

    it('says when there\'s nothing to show', async () => {
        const wrapper = await mountList(list, { items: [] });

        expect(wrapper.text()).toContain(list.empty);
        expect(wrapper.find('table').exists()).toBe(false);
    });

    it('says when it can\'t be loaded, & can be refreshed', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        const wrapper = await mountList(list);
        rejectQuery(list.query);
        await flushPromises();
        expect(wrapper.text()).toContain('There was a problem loading the');

        await buttonByText(wrapper, 'Refresh').trigger('click');
        expect(wrapper.text()).toContain(list.loading);
        expect(wrapper.text()).not.toContain('There was a problem loading the');

        resolveQuery(list.query, { [list.field]: [ list.item() ] });
        await flushPromises();
        expect(rows(wrapper)).toHaveLength(1);
    });

    it('says there was a problem when the result\'s missing', async () => {
        const wrapper = await mountList(list);
        resolveQuery(list.query, { [list.field]: null });
        await flushPromises();

        expect(wrapper.text()).toContain('There was a problem loading the');
    });

    it('shows how many there are, with pagination', async () => {
        const wrapper = await mountList(list, { items: [ list.item() ] });

        expect(normalizedText(wrapper)).toContain(list.count);
        expect(wrapper.findAll('a').some((link) => '2' === link.text())).toBe(true);
    });

    it('refreshes the list & the count', async () => {
        const wrapper = await mountList(list, { items: [ list.item() ] });

        await buttonByText(wrapper, 'Refresh').trigger('click');

        expect(refetchOf(list.query)).toHaveBeenCalledOnce();
        expect(refetchOf(list.countQuery)).toHaveBeenCalledOnce();
    });

    it('resets the filters', async () => {
        const wrapper = await mountList(list);
        // without the date, as the auth log's default is from now
        const requested = () => ({ ...variablesOf(list.query).filters.value, dateFrom: null });
        const initial = requested();

        await fieldByLabel(wrapper, list.option).setValue(true);
        await flushPromises();
        expect(requested()).not.toEqual(initial);

        await buttonByText(wrapper, 'Reset').trigger('click');
        await flushPromises();

        expect(requested()).toEqual(initial);
        expect(fieldByLabel(wrapper, list.option).element.checked).toBe(false);
    });
});

describe('the user list\'s rows', () => {
    it('show the user & link to them', async () => {
        const user = serverUser({ active: false, roles: [ 'ROLE_ADMIN' ] });
        const wrapper = await mountList(userList, { items: [ user ] });

        expect(rowTexts(wrapper))
            .toEqual([ [ user.email, user.name, 'Inactive', 'Never logged in', 'Admin', 'Edit' ] ]);
        const [ , name, , , , actions ] = rows(wrapper)[0];
        expect(linkOf(name)).toBe(`/user/${user.userId}/view`);
        expect(linkOf(actions)).toBe(`/user/${user.userId}/edit`);
    });

    it('have an Edit link only for the users they can edit', async () => {
        const items = [ serverUser(), serverUser({ roles: [ 'ROLE_SUPER_ADMIN' ] }) ];
        const editable = (wrapper) => rowTexts(wrapper).map((cells) => 'Edit' === cells.at(-1));

        expect(editable(await mountList(userList, { items }))).toEqual([ true, false ]);
        expect(editable(await mountList(userList, { items, roles: [ 'ROLE_SUPER_ADMIN' ] }))).toEqual([ true, true ]);
    });

    it.each([
        [ 'ADMIN', [ 'ROLE_ADMIN', 'ROLE_SUPER_ADMIN' ] ],
        [ 'USER', [ 'ROLE_USER' ] ],
    ])('are requested by role for the %s filter', async (role, roles) => {
        await mountList(userList, { filters: { role } });

        expect(variablesOf(GetUsersQuery).filters.value).toEqual({ roles, offset: 0 });
        expect(variablesOf(GetUserCountQuery).filters.value).toEqual({ roles, offset: 0 });
    });
});

describe('the messenger queue list\'s rows', () => {
    const times = (cells) => cells.map((cell) => cell.findComponent(LocalTime))
        .filter((time) => time.exists())
        .map((time) => time.props('datetime'));

    it('show a message that hasn\'t been delivered & link to it', async () => {
        const message = queueMessage();
        const wrapper = await mountList(messengerQueueList, { items: [ message ] });
        const [ cells ] = rows(wrapper);

        expect(cells[0].text()).toBe(String(message.id));
        expect(cells[1].text()).toBe('Queued');
        // the full class on a wide screen, otherwise only its name
        expect(cells[2].findAll('span').map((span) => span.text())).toEqual([ message.messageClass, 'SendReport' ]);
        expect(times(cells)).toEqual([ message.createdAt, message.availableAt ]);
        expect(cells[5].text()).toBe('–');
        expect(linkOf(cells[6])).toBe(`/messenger-queue/${message.id}/view`);
    });

    it('show a delivered message, a queue it doesn\'t know & no class', async () => {
        const message = queueMessage({
            queueName: 'other-queue',
            messageClass: null,
            deliveredAt: faker.date.recent().toISOString(),
        });
        const wrapper = await mountList(messengerQueueList, { items: [ message ] });
        const [ cells ] = rows(wrapper);

        expect(cells[1].text()).toBe('other-queue');
        expect(cells[2].findAll('span').map((span) => span.text())).toEqual([ '–', '–' ]);
        expect(times(cells)).toEqual([ message.createdAt, message.availableAt, message.deliveredAt ]);
    });
});

// who's shown for each kind of entry is in auth_log/deleted_users.spec.js
describe('the auth log list\'s rows', () => {
    it('show a sign in & link to it & the user', async () => {
        const item = authLog({
            user: { userId: faker.string.uuid(), email: faker.internet.email() },
            parsedUserAgent: { summary: 'Chrome 142 / Macintosh' },
        });
        const wrapper = await mountList(authLogList, { items: [ item ] });
        const [ cells ] = rows(wrapper);

        expect(cells[0].getComponent(LocalTime).props('datetime')).toBe(item.occurredAt);
        expect(cells.slice(1).map(normalizedText)).toEqual([
            'Successful Login',
            item.user.email,
            item.ipAddress,
            'Chrome 142 / Macintosh',
            '–',
            'View',
        ]);
        expect(linkOf(cells[2])).toBe(`/user/${item.user.userId}/view`);
        expect(linkOf(cells[6])).toBe(`/auth-log/${item.authLogId}/view`);
    });

    it('show why a sign in failed', async () => {
        const item = authLog({ eventType: 'LOGIN_FAILED', errorMessage: 'Invalid credentials.' });
        const [ cells ] = rows(await mountList(authLogList, { items: [ item ] }));

        expect(cells[1].text()).toBe('Failed Login');
        expect(cells[4].text()).toBe('–');
        expect(cells[5].text()).toBe('Invalid credentials.');
    });

    it('have a copy button only on the first for each IP address', async () => {
        const items = [ '192.0.2.1', '192.0.2.1', '192.0.2.2' ].map((ipAddress) => authLog({ ipAddress }));
        const wrapper = await mountList(authLogList, { items });

        expect(rows(wrapper).map((cells) => cells[3].findComponent(Copy).exists())).toEqual([ true, false, true ]);
    });

    describe('are requested', () => {
        const requested = () => variablesOf(GetAuthLogsQuery).filters.value;
        // the API's dates are in UTC, without a zone
        const utc = (...date) => new Date(...date).toISOString().slice(0, 19);

        beforeEach(() => {
            // only the date, as the list needs the timers
            vi.useFakeTimers({ toFake: [ 'Date' ] });
            vi.setSystemTime(new Date(2026, 5, 15, 14, 30));
        });

        afterEach(() => {
            vi.useRealTimers();
        });

        it.each([
            [ 'login', [ 'LOGIN' ] ],
            [ 'login_failed', [ 'LOGIN_FAILED' ] ],
            [ 'impersonation', [ 'IMPERSONATION_STARTED', 'IMPERSONATION_ENDED' ] ],
        ])('by event for the %s filter', async (eventType, eventTypes) => {
            await mountList(authLogList, { filters: { eventType } });

            expect(requested().eventTypes).toEqual(eventTypes);
        });

        it.each([
            [ undefined, utc(2026, 5, 14, 14, 30) ],
            [ 'LAST_HOUR', utc(2026, 5, 15, 13, 30) ],
            [ 'LAST_WEEK', utc(2026, 5, 8, 14, 30) ],
            [ 'LAST_MONTH', utc(2026, 4, 16, 14, 30) ],
            [ 'ALL', null ],
        ])('from the start of the %s range (the last 24 hours by default)', async (dateRange, dateFrom) => {
            await mountList(authLogList, { filters: { dateRange } });

            expect(requested()).toMatchObject({ dateFrom, dateTo: null });
        });

        it('for the whole of both days of a custom range, in their time zone', async () => {
            await mountList(authLogList, {
                filters: { dateRange: 'CUSTOM', customDateFrom: '2026-06-01', customDateTo: '2026-06-10' },
            });

            expect(requested()).toMatchObject({
                dateFrom: utc(2026, 5, 1),
                dateTo: utc(2026, 5, 10, 23, 59, 59),
            });
        });
    });
});
