import { computed, onMounted, ref, watch } from 'vue';
import cloneDeep from 'lodash/cloneDeep';
import isEqual from 'lodash/isEqual';
import { defineStore } from 'pinia';
import { useRoute, useRouter } from 'vue-router';

// filter changes closer together than this (eg typing) share one entry in the browser's history
const sameChangeMs = 1000;

const toOffset = (value) => Math.max(0, parseInt(value, 10) || 0);

// a link can be old or mangled, so only the list's own filters are used, & only a list where the default's one
const knownFilters = (queryFilters, defaults) => Object.fromEntries(
    Object.entries(queryFilters ?? {}).filter(([ name, value ]) => {
        if (!Object.hasOwn(defaults, name)) {
            return false;
        }
        if (Array.isArray(defaults[name])) {
            return Array.isArray(value);
        }

        return 'object' !== typeof value;
    }),
);

/**
 * The filters & offset each list was last on, by its route's name.
 */
export const useListFiltersStore = defineStore('listFiltersStore', {
    state: () => ({
        lists: {},
    }),
});

/**
 * A list's filters & page, kept in the URL (`?filters[q]=…&offset=…`) & remembered, so a link to the list without
 * either (eg "Return to list") returns to how it was left. Otherwise the URL decides both.
 *
 * - routeName: the list's route, which it's remembered by, so there can only be one per route
 * - defaults: every filter & its default ([] for one with several values): any others in the URL are ignored. Those at
 *   their default, or empty, are left out of the URL
 * - clean: removes the filters that aren't valid from a copy of them, for the ones from the URL (they're strings) &
 *   the ones going to it
 * - pageSize: must match the Pagination component's itemsPerPage & the API's limit
 */
export const useListFilters = ({ routeName, defaults, clean = (filters) => filters, pageSize = 30 }) => {
    const route = useRoute();
    const router = useRouter();
    const store = useListFiltersStore();

    const fromQuery = (query) => ({
        filters: { ...cloneDeep(defaults), ...clean(knownFilters(query.filters, defaults)) },
        offset: toOffset(query.offset),
    });

    const useRemembered = undefined === route.query.filters && undefined === route.query.offset;
    const initial = (useRemembered && store.lists[routeName]) || fromQuery(route.query);

    const filters = ref(cloneDeep(initial.filters));
    const offset = ref(initial.offset);

    /**
     * The filters that aren't at their default. Copied, as one with several values can be changed in place.
     */
    const appliedFilters = computed(() => Object.fromEntries(
        Object.entries(clean(cloneDeep(filters.value))).filter(([ name, value ]) => {
            return ![ null, undefined, '' ].includes(value) && !isEqual(value, defaults[name]);
        }),
    ));

    let urlFilters = appliedFilters.value;
    let filtersChangedAt = 0;

    const updateUrl = (replace) => {
        const query = { filters: appliedFilters.value };
        if (offset.value > 0) {
            query.offset = offset.value;
        }

        router.push({ name: routeName, query, replace });
    };

    onMounted(() => updateUrl(true));

    // sync, so the URL is only updated once, with both the filters & the first page
    watch(filters, () => {
        offset.value = 0;
    }, { deep: true, flush: 'sync' });

    watch([ filters, offset ], () => {
        store.lists[routeName] = { filters: cloneDeep(filters.value), offset: offset.value };
    }, { deep: true, immediate: true });

    // eg the back button or a page's link
    watch(() => route.query, (query) => {
        // it's also called when leaving the list
        if (route.name !== routeName) {
            return;
        }

        const next = fromQuery(query);
        if (!isEqual(query.filters ?? {}, urlFilters)) {
            filters.value = next.filters;
            urlFilters = appliedFilters.value;
            filtersChangedAt = 0;
        }
        // after the filters, as changing them goes to the first page
        offset.value = next.offset;
    });

    watch([ appliedFilters, offset ], ([ applied ]) => {
        // a new page is already in the history, from its link
        if (isEqual(applied, urlFilters)) {
            updateUrl(true);

            return;
        }

        const now = Date.now();
        updateUrl(now - filtersChangedAt < sameChangeMs);
        urlFilters = applied;
        filtersChangedAt = now;
    });

    const resetFilters = () => {
        filters.value = cloneDeep(defaults);
    };

    /**
     * Goes to the last page when the offset is past the end, eg records have been deleted since. Call it with each
     * result of the count query, not when the count changes: another page or filter can have the same count.
     */
    const limitOffsetTo = (total) => {
        if (null == total || 0 === offset.value || offset.value < total) {
            return;
        }

        offset.value = Math.max(0, Math.ceil(total / pageSize) - 1) * pageSize;
    };

    return { filters, offset, appliedFilters, resetFilters, limitOffsetTo };
};
