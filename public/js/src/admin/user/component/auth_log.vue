<template>
    <div class="record_view-item_wrap max-w-6xl mt-16">
        <div class="record_view-header_wrap">
            <h3 class="m-0">Authentication History</h3>
            <div class="record_view-header_actions">
                <RouterLink :to="authLogRoute">View in Authentication Log</RouterLink>
            </div>
        </div>
        <LoadingSpinner v-if="state.matches('loading')">
            Loading authentication history…
        </LoadingSpinner>
        <div v-else-if="state.matches('error')" class="text-center italic">
            There was a problem loading the authentication history. Please try again later.
        </div>
        <template v-else-if="state.matches('loaded')">
            <div v-if="!authLogs.length" class="text-center italic">
                No history available.
            </div>
            <template v-else>
                <Pagination class="my-2"
                            :count="authLogsCount"
                            :offset="offset"
                            :items-per-page="itemsPerPage"
                            @update:offset="offset = $event" />
                <RecordCount :count="authLogs.length" :total="authLogsCount" noun="entry" />
                <RecordList :headings="headings"
                            :items="authLogs"
                            :cell-classes="[ null, null, null, null, null, 'record_list-col-actions' ]">
                    <template #col1="{ item }">
                        <LocalTime :datetime="item.occurredAt" />
                    </template>
                    <template #col2="{ item }">
                        <template v-if="'IMPERSONATION_STARTED' === item.eventType">
                            {{ item.impersonatedUser?.userId === props.userId
                                ? 'Impersonation Started'
                                : 'Started Impersonating' }}
                        </template>
                        <EventTypeLabel v-else :event-type="item.eventType" />
                        <div v-if="item.impersonatedUser" class="text-sm text-gray-500">
                            <template v-if="item.impersonatedUser.userId === props.userId">
                                by <RouterLink v-if="item.user" :to="userViewRoute(item.user)">
                                    {{ item.user.email }}
                                </RouterLink>
                                <template v-else>a deleted user</template>
                            </template>
                            <template v-else>→
                                <RouterLink :to="userViewRoute(item.impersonatedUser)">
                                    {{ item.impersonatedUser.email }}
                                </RouterLink>
                            </template>
                        </div>
                        <div v-else-if="isImpersonation(item)" class="text-sm text-gray-500">
                            → {{ item.email ?? 'Deleted user' }}
                        </div>
                        <div v-else-if="'LOGIN' !== item.eventType && item.email" class="text-sm text-gray-500">
                            {{ item.email }}
                        </div>
                    </template>
                    <template #col3="{ item }">
                        {{ item.ipAddress }}
                        <Copy v-if="copyAuthLogIds.has(item.authLogId)"
                              :text="item.ipAddress"
                              title="Copy IP address" />
                    </template>
                    <template #col4="{ item }">
                        <template v-if="item.parsedUserAgent?.summary">{{ item.parsedUserAgent?.summary }}</template>
                        <span v-else class="empty-value">–</span>
                    </template>
                    <template #col5="{ item }">
                        <template v-if="item.errorMessage">{{ item.errorMessage }}</template>
                        <span v-else class="empty-value">–</span>
                    </template>
                    <template #col6="{ item }">
                        <RouterLink :to="{ name: 'admin-auth-log-view', params: { authLogId: item.authLogId } }">
                            View
                        </RouterLink>
                    </template>
                </RecordList>
                <Pagination class="my-4"
                            :count="authLogsCount"
                            :offset="offset"
                            :items-per-page="itemsPerPage"
                            :arrow-events="false"
                            @update:offset="offset = $event" />
            </template>
        </template>
    </div>
</template>

<script setup>
import { computed, ref } from 'vue';
import { createMachine } from 'xstate';
import { useMachine } from '@xstate/vue';
import { view as stateMachineConfig } from '@/common/state_machines';
import { useQuery } from '@vue/apollo-composable';
import { GetUserAuthLogsQuery } from '@/admin/queries/user.query.graphql';
import { logError } from '@/common/lib';
import EventTypeLabel from '@/admin/auth_log/component/event_type_label.vue';
import { latestAuthLogIdsPerIp } from '@/admin/auth_log/latest_per_ip';
import RecordCount from '@/common/record_count.vue';
import RecordList from '@/common/record_list.vue';
import Pagination from '@/common/pagination.vue';
import Copy from '@/common/copy.vue';
import { isImpersonation } from '@/admin/auth_log/impersonation';

const props = defineProps({
    userId: {
        type: String,
        required: true,
    },
    email: {
        type: String,
        required: true,
    },
});

const stateMachine = createMachine(stateMachineConfig);
const { snapshot: state, send: sendEvent } = useMachine(stateMachine);

const authLogs = ref([]);
const authLogsCount = ref(0);
const offset = ref(0);
const itemsPerPage = 10;
const copyAuthLogIds = computed(() => latestAuthLogIdsPerIp(authLogs.value));
const headings = [ 'Date/Time', 'Event', 'IP Address', 'User Agent', 'Error', '' ];

const { onResult, onError, refetch } = useQuery(
    GetUserAuthLogsQuery,
    () => ({ userId: props.userId, offset: offset.value, limit: itemsPerPage }),
);

onResult(({ data }) => {
    if (data?.User) {
        authLogs.value = data.User.authLogs;
        authLogsCount.value = data.User.authLogsCount;
        sendEvent({ type: 'LOADED' });
    } else {
        sendEvent({ type: 'ERROR' });
    }
});

onError((error) => {
    logError(error);
    sendEvent({ type: 'ERROR' });
});

// all time, as the list defaults to the last 24 hours
const authLogRoute = computed(() => ({
    name:  'admin-auth-log',
    query: { filters: { q: props.email, dateRange: 'ALL' } },
}));

defineExpose({ refresh: () => refetch() });

const userViewRoute = (user) => ({ name: 'admin-user-view', params: { userId: user.userId } });
</script>
