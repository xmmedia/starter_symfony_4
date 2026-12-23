import { beforeEach, describe, expect, it } from 'vitest';
import { createPinia } from 'pinia';
import { flushPromises, mount } from '@vue/test-utils';
import { createTestRouter } from '@tests/helpers/router';
import { parseQuery, stringifyQuery } from '@/common/router_helpers';
import { useListFilters } from '@/common/list_filters';

let router;
let pinia;

const defaults = { q: null, status: 'ACTIVE', archived: false };

const mountList = (options = {}) => mount({
    setup: () => useListFilters({ routeName: 'users', defaults, ...options }),
    template: '<div />',
}, {
    global: { plugins: [ router, pinia ] },
});

const leaveFrom = async (wrapper) => {
    await router.push({ name: 'other' });
    await flushPromises();
    wrapper.unmount();
};

describe('useListFilters', () => {
    beforeEach(async () => {
        router = await createTestRouter([ 'users', 'other' ], { parseQuery, stringifyQuery });
        pinia = createPinia();
    });

    it.each([
        [ 'set', '60', 60 ],
        [ 'missing', undefined, 0 ],
        [ 'not a number', 'abc', 0 ],
        [ 'negative', '-5', 0 ],
    ])('starts at the offset in the URL when it\'s %s', async (label, value, expected) => {
        await router.push({ name: 'users', query: undefined === value ? {} : { offset: value } });

        expect(mountList().vm.offset).toBe(expected);
    });

    it('follows the URL, including back to the first page', async () => {
        const wrapper = mountList();

        await router.push({ name: 'users', query: { offset: '30' } });
        await flushPromises();
        expect(wrapper.vm.offset).toBe(30);

        await router.push({ name: 'users' });
        await flushPromises();
        expect(wrapper.vm.offset).toBe(0);
    });

    describe('coming back to the list', () => {
        beforeEach(async () => {
            await router.push({ name: 'users', query: { offset: '30' } });
            await leaveFrom(mountList());
        });

        it('returns to the page it was on', async () => {
            await router.push({ name: 'users' });

            expect(mountList().vm.offset).toBe(30);
        });

        it('uses the URL\'s offset over the remembered one', async () => {
            await router.push({ name: 'users', query: { offset: '60' } });

            expect(mountList().vm.offset).toBe(60);
        });

        it('starts on the first page when the URL has its own filters', async () => {
            await router.push({ name: 'users', query: { filters: { q: 'a' } } });

            expect(mountList().vm.offset).toBe(0);
        });
    });

    describe('the filters', () => {
        it('are the defaults, with the URL\'s cleaned', async () => {
            await router.push({ name: 'users', query: { filters: { q: 'a', status: 'INVALID', archived: 'true' } } });
            const wrapper = mountList({
                clean: (values) => {
                    if (![ 'ACTIVE', 'INACTIVE' ].includes(values.status)) {
                        delete values.status;
                    }

                    return { ...values, archived: [ true, 'true' ].includes(values.archived) };
                },
            });

            expect(wrapper.vm.filters).toEqual({ q: 'a', status: 'ACTIVE', archived: true });
            expect(wrapper.vm.appliedFilters).toEqual({ q: 'a', archived: true });
        });

        it.each([
            [ 'one the list doesn\'t have', 'filters[old]=a', {}, '/users' ],
            [ 'an object for a single value', 'filters[q][x]=1', {}, '/users' ],
            [
                'one the list doesn\'t have, with one it does',
                'filters[old]=a&filters[q]=b',
                { q: 'b' },
                '?filters[q]=b',
            ],
            [ 'several values', 'filters[tags][0]=a&filters[tags][1]=b', { tags: [ 'a', 'b' ] }, '[tags][1]=b' ],
            [ 'a single value for several', 'filters[tags]=a', {}, '/users' ],
        ])('ignore the URL\'s when they\'re unknown or malformed: %s', async (label, query, applied, url) => {
            await router.push('/users?' + query);
            const wrapper = mountList({ defaults: { ...defaults, tags: [] } });
            await flushPromises();

            expect(wrapper.vm.appliedFilters).toEqual(applied);
            expect(wrapper.vm.filters).toEqual({ ...defaults, tags: [], ...applied });
            expect(decodeURIComponent(router.currentRoute.value.fullPath).endsWith(url)).toBe(true);
        });

        it('are only applied when they\'re not empty or the default', () => {
            const wrapper = mountList();
            expect(wrapper.vm.appliedFilters).toEqual({});

            Object.assign(wrapper.vm.filters, { q: '', status: 'INACTIVE' });
            expect(wrapper.vm.appliedFilters).toEqual({ status: 'INACTIVE' });
        });

        it('can have several values that are changed in place', async () => {
            await router.push({ name: 'users' });
            const wrapper = mountList({ defaults: { ...defaults, tags: [] } });
            await flushPromises();

            wrapper.vm.filters.tags.push('a');
            await flushPromises();
            expect(wrapper.vm.appliedFilters).toEqual({ tags: [ 'a' ] });
            expect(router.currentRoute.value.query.filters).toEqual({ tags: [ 'a' ] });

            wrapper.vm.filters.tags.push('b');
            await flushPromises();
            expect(router.currentRoute.value.query.filters).toEqual({ tags: [ 'a', 'b' ] });

            wrapper.vm.resetFilters();
            await flushPromises();
            expect(wrapper.vm.filters.tags).toEqual([]);
            expect(router.currentRoute.value.fullPath).toBe('/users');
        });

        it('add to the history when one with several values is changed in place', async () => {
            await router.push({ name: 'users', query: { filters: { tags: [ 'a' ] } } });
            const wrapper = mountList({ defaults: { ...defaults, tags: [] } });
            await flushPromises();

            wrapper.vm.filters.tags.push('b');
            await flushPromises();
            router.back();
            await flushPromises();

            expect(wrapper.vm.filters.tags).toEqual([ 'a' ]);
        });

        it('go back to the defaults & the first page when they\'re reset', async () => {
            await router.push({ name: 'users', query: { filters: { q: 'a' }, offset: '30' } });
            const wrapper = mountList();
            await flushPromises();

            wrapper.vm.resetFilters();
            await flushPromises();

            expect(wrapper.vm.filters).toEqual(defaults);
            expect(wrapper.vm.offset).toBe(0);
            expect(router.currentRoute.value.fullPath).toBe('/users');
        });

        it('are remembered, but not added to a URL with its own filters or offset', async () => {
            await router.push({ name: 'users', query: { filters: { q: 'a' }, offset: '30' } });
            await leaveFrom(mountList());

            await router.push({ name: 'users' });
            const remembered = mountList();
            await flushPromises();
            expect(remembered.vm.filters.q).toBe('a');
            expect(remembered.vm.offset).toBe(30);
            await leaveFrom(remembered);

            await router.push({ name: 'users', query: { filters: { status: 'INACTIVE' } } });
            const linked = mountList();
            await flushPromises();
            expect(linked.vm.filters).toEqual({ ...defaults, status: 'INACTIVE' });
            await leaveFrom(linked);

            await router.push({ name: 'users', query: { offset: '30' } });
            expect(mountList().vm.filters).toEqual(defaults);
        });
    });

    describe('limitOffsetTo', () => {
        it('uses the list\'s page size', async () => {
            await router.push({ name: 'users', query: { offset: '100' } });
            const wrapper = mountList({ pageSize: 50 });

            wrapper.vm.limitOffsetTo(80);

            expect(wrapper.vm.offset).toBe(50);
        });

        it.each([
            [ 'past the end', 61, 60 ],
            [ 'past the end, with the last page full', 60, 30 ],
            [ 'past the end, with nothing left', 0, 0 ],
            [ 'on the last page', 91, 90 ],
        ])('goes to the last page only when it\'s past it: %s', async (label, total, expected) => {
            await router.push({ name: 'users', query: { offset: '90' } });
            const wrapper = mountList();
            wrapper.vm.limitOffsetTo(undefined);
            expect(wrapper.vm.offset).toBe(90);

            wrapper.vm.limitOffsetTo(total);

            expect(wrapper.vm.offset).toBe(expected);
        });
    });
});
