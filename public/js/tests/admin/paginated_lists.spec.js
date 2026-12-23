import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia } from 'pinia';
import { flushPromises, mount } from '@vue/test-utils';
import { createTestRouter } from '@tests/helpers/router';
import { resetApollo, resolveQuery, variablesOf } from '@tests/helpers/apollo_composable';
import { parseQuery, stringifyQuery } from '@/common/router_helpers';
import AuthLogList from '@/admin/auth_log/list.vue';
import MessengerQueueList from '@/admin/messenger_queue/list.vue';
import UserList from '@/admin/user/list.vue';
import FilterFormAuthLog from '@/admin/auth_log/component/filter_form.vue';
import FilterFormMessengerQueue from '@/admin/messenger_queue/component/filter_form.vue';
import FilterFormUser from '@/admin/user/component/filter_form.vue';
import { GetAuthLogsQuery, GetAuthLogsCountQuery } from '@/admin/queries/auth_log.query.graphql';
import {
    GetMessengerQueueMessagesQuery,
    GetMessengerQueueMessageCountQuery,
} from '@/admin/queries/messenger_queue_message.query.graphql';
import { GetUsersQuery, GetUserCountQuery } from '@/admin/queries/user.query.graphql';

vi.mock('@vue/apollo-composable', async () => await import('@tests/helpers/apollo_composable'));

const lists = [ {
    routeName: 'admin-user',
    component: UserList,
    filterForm: FilterFormUser,
    filter: { role: 'ADMIN' },
    otherValue: 'USER',
    query: GetUsersQuery,
    countQuery: GetUserCountQuery,
    countField: 'UserCount',
}, {
    routeName: 'admin-auth-log',
    component: AuthLogList,
    filterForm: FilterFormAuthLog,
    filter: { eventType: 'login' },
    otherValue: 'login_failed',
    query: GetAuthLogsQuery,
    countQuery: GetAuthLogsCountQuery,
    countField: 'AuthLogsCount',
}, {
    routeName: 'admin-messenger-queue',
    component: MessengerQueueList,
    filterForm: FilterFormMessengerQueue,
    filter: { queueName: 'failed' },
    otherValue: 'default',
    query: GetMessengerQueueMessagesQuery,
    countQuery: GetMessengerQueueMessageCountQuery,
    countField: 'MessengerQueueMessageCount',
} ];

describe.each(lists)('the $routeName list\'s page', (list) => {
    let router;
    let pinia;

    const mountList = async () => {
        const wrapper = mount(list.component, {
            global: {
                plugins: [ router, pinia ],
                stubs: { teleport: true, FilterForm: true, LoadingSpinner: true, LocalTime: true },
            },
        });
        await flushPromises();

        return wrapper;
    };
    const goTo = async (query) => {
        await router.push({ name: list.routeName, query });
        await flushPromises();
    };
    const back = async () => {
        router.back();
        await flushPromises();
    };
    const urlOffset = () => +(router.currentRoute.value.query.offset ?? 0);
    const requestedOffset = () => variablesOf(list.query).filters.value.offset ?? 0;

    beforeEach(async () => {
        resetApollo();
        router = await createTestRouter([ 'view', list.routeName, 'admin-user-add' ], { parseQuery, stringifyQuery });
        pinia = createPinia();
        // the router resets itself when the last app using it is unmounted, so this one stays while the list doesn't
        mount({ template: '<div />' }, { global: { plugins: [ router ] } });
        await goTo();
    });

    it('is remembered by a link back to the list', async () => {
        const wrapper = await mountList();
        await goTo({ offset: 30 });
        await router.push({ name: 'view' });
        await flushPromises();
        wrapper.unmount();
        resetApollo();

        await goTo();
        await mountList();

        expect(requestedOffset()).toBe(30);
        expect(urlOffset()).toBe(30);

        // the link's URL was replaced, so back leaves the list
        await back();
        expect(router.currentRoute.value.name).toBe('view');
    });

    it('goes back to the first page with one press of the back button', async () => {
        const wrapper = await mountList();
        // the pagination's links have every filter, which the list then cleans out of the URL
        await goTo({ filters: wrapper.findComponent(list.filterForm).props('modelValue'), offset: 30 });
        expect(requestedOffset()).toBe(30);

        await back();

        expect(requestedOffset()).toBe(0);
        expect(urlOffset()).toBe(0);
        expect(router.currentRoute.value.name).toBe(list.routeName);
    });

    it('is the first when a filter changes, with back returning to the page & filters before it', async () => {
        const wrapper = await mountList();
        await goTo({ offset: 30 });

        const form = wrapper.findComponent(list.filterForm);
        const before = { ...form.props('modelValue') };
        // changed in place, as the form's fields do
        Object.assign(form.props('modelValue'), list.filter);
        await flushPromises();

        expect(requestedOffset()).toBe(0);
        expect(router.currentRoute.value.query).toEqual({ filters: list.filter });

        await back();
        expect(requestedOffset()).toBe(30);
        expect(urlOffset()).toBe(30);
        expect(form.props('modelValue')).toEqual(before);

        router.forward();
        await flushPromises();
        expect(requestedOffset()).toBe(0);
        expect(form.props('modelValue')).toEqual({ ...before, ...list.filter });
    });

    it('ignores an invalid filter in the URL', async () => {
        const [ name ] = Object.keys(list.filter);
        await goTo({ filters: { [name]: 'bogus' } });
        const wrapper = await mountList();

        expect(wrapper.findComponent(list.filterForm).props('modelValue')[name]).toBe('ALL');
        expect(router.currentRoute.value.query.filters).toEqual({});
    });

    it('has one history entry for filter changes close together, eg typing', async () => {
        const wrapper = await mountList();
        await goTo({ offset: 30 });

        const filters = wrapper.findComponent(list.filterForm).props('modelValue');
        const [ [ name, value ] ] = Object.entries(list.filter);
        for (const changed of [ value, list.otherValue, value ]) {
            wrapper.findComponent(list.filterForm).props('modelValue')[name] = changed;
            await flushPromises();
        }
        expect(filters[name]).toBe(value);

        await back();
        expect(urlOffset()).toBe(30);
        expect(router.currentRoute.value.query.filters).toBeUndefined();
    });

    it('is the last one when it\'s past the end & the count is the same as before', async () => {
        await mountList();
        resolveQuery(list.countQuery, { [list.countField]: 10 });
        await goTo({ offset: 30 });
        expect(requestedOffset()).toBe(30);

        resolveQuery(list.countQuery, { [list.countField]: 10 });
        await flushPromises();

        expect(requestedOffset()).toBe(0);
        expect(urlOffset()).toBe(0);
    });

    it('stays until the count arrives, then is the last one if it\'s past the end', async () => {
        await goTo({ offset: 90 });
        await mountList();
        expect(requestedOffset()).toBe(90);

        resolveQuery(list.countQuery, { [list.countField]: 45 });
        await flushPromises();

        expect(requestedOffset()).toBe(30);
        expect(urlOffset()).toBe(30);
    });
});

describe('the auth log\'s dates', () => {
    it.each([
        [ 'an unknown range', { dateRange: 'bogus' }, {} ],
        [
            'an invalid date',
            { dateRange: 'CUSTOM', customDateFrom: 'bogus', customDateTo: '2026-12-31' },
            { dateRange: 'CUSTOM', customDateTo: '2026-12-31' },
        ],
    ])('ignore %s in the URL', async (label, filters, expected) => {
        resetApollo();
        const router = await createTestRouter([ 'admin-auth-log' ], { parseQuery, stringifyQuery });
        await router.push({ name: 'admin-auth-log', query: { filters } });
        mount(AuthLogList, {
            global: {
                plugins: [ router, createPinia() ],
                stubs: { teleport: true, FilterForm: true, LoadingSpinner: true, LocalTime: true },
            },
        });
        await flushPromises();

        expect(router.currentRoute.value.query.filters).toEqual(expected);
    });
});
