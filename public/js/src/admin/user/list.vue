<template>
    <div>
        <Teleport to="#header-page-title"><span>Users</span></Teleport>
        <Teleport to="#header-actions">
            <RouterLink :to="{ name: 'admin-user-add' }"
                        class="header-action header-action-main">Add User</RouterLink>
            <div class="header-secondary_actions">
                <button type="button" class="button-link" @click="refresh">Refresh</button>
            </div>
        </Teleport>

        <FilterForm v-model="filters" @reset="resetFilters" />

        <LoadingSpinner v-if="state.matches('loading')">
            Loading users…
        </LoadingSpinner>
        <div v-if="state.matches('error')" class="text-center italic">
            There was a problem loading the user list. Please try again later.
        </div>

        <template v-if="state.matches('loaded')">
            <div v-if="users.length === 0" class="text-center italic">
                No users were found.
            </div>

            <template v-else>
                <Pagination route-name="admin-user"
                            :count="userCount || 0"
                            :offset="offset"
                            :route-query-additions="{ filters: appliedFilters }"
                            class="my-2" />

                <RecordCount :count="users.length" :total="userCount" noun="user" />

                <RecordList :headings="[ 'Username', 'Name', 'Account Status', 'Last Login', 'Role', '' ]"
                            :items="users"
                            :cell-classes="[ null, null, null, null, null, 'record_list-col-actions' ]">
                    <template #col1="{ item }">
                        {{ item.email }}
                    </template>
                    <template #col2="{ item }">
                        <RouterLink :to="{ name: 'admin-user-view', params: { userId: item.userId } }">
                            {{ item.name }}
                        </RouterLink>
                    </template>
                    <template #col3="{ item }">
                        <AccountStatus :user="item" />
                    </template>
                    <template #col4="{ item }">
                        <LastLogin :user="item" />
                    </template>
                    <template #col5="{ item }">
                        {{ rootStore.availableRoles[item.roles[0]] }}
                    </template>
                    <template #col6="{ item }">
                        <RouterLink v-if="rootStore.canEditUser(item)"
                                    :to="{ name: 'admin-user-edit', params: { userId: item.userId } }">
                            Edit
                        </RouterLink>
                    </template>
                </RecordList>

                <Pagination route-name="admin-user"
                            :count="userCount || 0"
                            :offset="offset"
                            :route-query-additions="{ filters: appliedFilters }"
                            :arrow-events="false"
                            class="my-4" />
            </template>
        </template>
    </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue';
import { createMachine } from 'xstate';
import { useMachine } from '@xstate/vue';
import { useRootStore } from '@/admin/stores/root';
import { useQuery } from '@vue/apollo-composable';
import { GetUsersQuery, GetUserCountQuery } from '../queries/user.query.graphql';
import FilterForm from './component/filter_form.vue';
import { useListFilters } from '@/common/list_filters';
import { list as stateMachineConfig } from '@/common/state_machines';
import Pagination from '@/common/pagination.vue';
import RecordCount from '@/common/record_count.vue';
import RecordList from '@/common/record_list.vue';
import AccountStatus from './component/account_status.vue';
import LastLogin from './component/last_login.vue';

const rootStore = useRootStore();

const stateMachine = createMachine(stateMachineConfig);
const { snapshot: state, send: sendEvent } = useMachine(stateMachine);

const users = ref();
const { filters, offset, appliedFilters, resetFilters, limitOffsetTo } = useListFilters({
    routeName: 'admin-user',
    defaults: {
        q: null,
        role: 'ALL',
        accountStatus: 'ALL',
    },
    clean: (values) => {
        if (![ 'ACTIVE', 'INACTIVE' ].includes(values.accountStatus)) {
            delete values.accountStatus;
        }
        if (![ 'ADMIN', 'USER' ].includes(values.role)) {
            delete values.role;
        }

        return values;
    },
});

const gqlFilters = computed(() => {
    const { role, ...gql } = appliedFilters.value;

    switch (role) {
        case 'ADMIN':
            gql.roles = [ 'ROLE_ADMIN', 'ROLE_SUPER_ADMIN' ];
            break;
        case 'USER':
            gql.roles = [ 'ROLE_USER' ];
            break;
    }

    return { ...gql, offset: offset.value };
});

const { loading, onResult, onError, refetch: usersRefetch } = useQuery(
    GetUsersQuery,
    { filters: gqlFilters },
    { debounce: 500 },
);
onResult(({ data: { Users } }) => {
    if (!Users) {
        sendEvent({ type: 'ERROR' });

        return;
    }

    users.value = Users;
    sendEvent({ type: 'LOADED' });
});
onError(() => {
    sendEvent({ type: 'ERROR' });
});

const { result: userCountResult, onResult: onCountResult, refetch: userCountRefetch } = useQuery(
    GetUserCountQuery,
    { filters: gqlFilters },
    { debounce: 500 },
);
const userCount = computed(() => userCountResult.value?.UserCount);
onCountResult(({ data }) => limitOffsetTo(data?.UserCount));

watch(loading, (loading) => {
    if (loading) {
        sendEvent({ type: 'UPDATE' });
    }
});

const refresh = () => {
    sendEvent({ type: 'UPDATE' });
    usersRefetch();
    userCountRefetch();
};
</script>
