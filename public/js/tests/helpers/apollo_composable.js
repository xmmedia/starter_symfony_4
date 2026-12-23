import { ref, toValue, watch } from 'vue';
import { vi } from 'vitest';

// Fakes for @vue/apollo-composable's useQuery() & useMutation(), keyed by the GraphQL document. A spec mocks the
// module with this file:
//   vi.mock('@vue/apollo-composable', async () => await import('@tests/helpers/apollo_composable'));
// then, once the component's called useQuery(), sends its result with resolveQuery() (or an error with
// rejectQuery()), checks what it asked for with variablesOf() & optionsOf(), & what a mutation was called with
// through mutationOf(). Call resetApollo() in beforeEach.
//
// A component can use the same document more than once (eg with other variables): resolveQuery() & rejectQuery()
// answer every call, or only the nth with { call: n }, & variablesOf() & optionsOf() read the first, or the nth.
// A result sent before the component's called useQuery() is what its calls start with.
const queries = new Map();
const mutations = new Map();

const queryOf = (document) => {
    if (!queries.has(document)) {
        queries.set(document, {
            calls: [],
            refetch: vi.fn().mockResolvedValue({}),
            // what a new call starts with, once the result or error's been sent for every call
            sent: null,
        });
    }

    return queries.get(document);
};

const callsOf = (document, call) => {
    const { calls } = queryOf(document);
    if (undefined === call) {
        return calls;
    }
    if (!calls[call]) {
        throw new Error(`useQuery() hasn't been called ${call + 1} time(s) with the document`);
    }

    return [ calls[call] ];
};

const setResult = (state, data) => {
    state.result.value = data;
    state.loading.value = false;
    state.error.value = null;
    state.resultHandlers.forEach((handler) => handler({ data, loading: false }));
};

const setError = (state, error) => {
    state.loading.value = false;
    state.error.value = error;
    state.errorHandlers.forEach((handler) => handler(error));
};

export const useQuery = vi.fn((document, variables, options) => {
    const query = queryOf(document);
    const state = {
        variables,
        options,
        result: ref(null),
        loading: ref(true),
        error: ref(null),
        resultHandlers: [],
        errorHandlers: [],
    };
    query.calls.push(state);
    // Apollo watches the variables, which affects the order the component's own watchers run in
    watch(() => toValue(variables), () => {}, { deep: true });

    if (query.sent) {
        state.result.value = query.sent.data ?? null;
        state.loading.value = false;
        state.error.value = query.sent.error ?? null;
    }

    return {
        result: state.result,
        loading: state.loading,
        error: state.error,
        refetch: query.refetch,
        onResult: (handler) => state.resultHandlers.push(handler),
        onError: (handler) => state.errorHandlers.push(handler),
    };
});

const mutationOf = (document) => {
    if (!mutations.has(document)) {
        mutations.set(document, { mutate: vi.fn().mockResolvedValue({}) });
    }

    return mutations.get(document).mutate;
};

export const useMutation = vi.fn((document) => ({ mutate: mutationOf(document) }));

// the query's result arrives: as Apollo does, it sets the result & calls the onResult handlers
export const resolveQuery = (document, data, { call } = {}) => {
    if (undefined === call) {
        queryOf(document).sent = { data };
    }
    callsOf(document, call).forEach((state) => setResult(state, data));
};

// the query fails: as Apollo does, it sets the error & calls the onError handlers
export const rejectQuery = (document, error = new Error('query failed'), { call } = {}) => {
    if (undefined === call) {
        queryOf(document).sent = { error };
    }
    callsOf(document, call).forEach((state) => setError(state, error));
};

// what the component's first (or nth) call with the document asks for now: a getter or ref is read, as Apollo does,
// so it follows the component's state
export const variablesOf = (document, call = 0) => toValue(callsOf(document, call)[0].variables);
export const optionsOf = (document, call = 0) => toValue(callsOf(document, call)[0].options);

// how many times the component called useQuery() with the document
export const queryCallCount = (document) => queryOf(document).calls.length;

// the document's refetch(), a spy shared by its calls
export const refetchOf = (document) => queryOf(document).refetch;

export { mutationOf };

export const resetApollo = () => {
    queries.clear();
    mutations.clear();
};
