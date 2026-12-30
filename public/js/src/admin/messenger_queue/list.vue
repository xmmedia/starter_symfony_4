<template>
    <div>
        <Teleport to="#header-page-title"><span>Messenger Queue</span></Teleport>
        <Teleport to="#header-actions">
            <div class="header-secondary_actions">
                <button type="button" class="button-link" @click="refresh">Refresh</button>
            </div>
        </Teleport>

        <FilterForm v-model="filters" @reset="resetFilters" />

        <LoadingSpinner v-if="state.matches('loading')">
            Loading messenger queue…
        </LoadingSpinner>
        <div v-if="state.matches('error')" class="text-center italic">
            There was a problem loading the queue. Please try again later.
        </div>

        <template v-if="state.matches('loaded')">
            <div v-if="!messages.length" class="text-center italic">
                No queued messages found.
            </div>
            <template v-else>
                <Pagination route-name="admin-messenger-queue"
                            :count="messageCount"
                            :offset="offset"
                            :route-query-additions="{ filters: appliedFilters }"
                            class="my-2" />

                <RecordCount :count="messages.length" :total="messageCount" noun="message" />
                <RecordList :headings="headings"
                            :items="messages"
                            :cell-classes="[ null, null, null, null, null, null, 'record_list-col-actions' ]">
                    <template #col1="{ item }">
                        {{ item.id }}
                    </template>
                    <template #col2="{ item }">
                        {{ queueName(item.queueName) }}
                    </template>
                    <template #col3="{ item }">
                        <div v-if="item.messageClass" class="text-sm font-mono break-all">
                            <span class="hidden xl:inline">{{ item.messageClass }}</span>
                            <span class="xl:hidden">{{ shortClass(item.messageClass) }}</span>
                        </div>
                        <span v-else class="empty-value">–</span>
                    </template>
                    <template #col4="{ item }">
                        <LocalTime :datetime="item.createdAt" />
                    </template>
                    <template #col5="{ item }">
                        <LocalTime :datetime="item.availableAt" />
                    </template>
                    <template #col6="{ item }">
                        <LocalTime v-if="item.deliveredAt" :datetime="item.deliveredAt" />
                        <span v-else class="empty-value">–</span>
                    </template>
                    <template #col7="{ item }">
                        <RouterLink :to="{ name: 'admin-messenger-queue-view', params: { id: item.id } }">
                            View
                        </RouterLink>
                    </template>
                </RecordList>

                <Pagination route-name="admin-messenger-queue"
                            :count="messageCount"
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
import { useQuery } from '@vue/apollo-composable';
import {
    GetMessengerQueueMessagesQuery,
    GetMessengerQueueMessageCountQuery,
} from '@/admin/queries/messenger_queue_message.query.graphql';
import { logError } from '@/common/lib';
import FilterForm from './component/filter_form.vue';
import RecordCount from '@/common/record_count.vue';
import RecordList from '@/common/record_list.vue';
import { useListFilters } from '@/common/list_filters';
import { list as stateMachineConfig } from '@/common/state_machines';
import Pagination from '@/common/pagination.vue';

const stateMachine = createMachine(stateMachineConfig);
const { snapshot: state, send: sendEvent } = useMachine(stateMachine);

const { filters, offset, appliedFilters, resetFilters, limitOffsetTo } = useListFilters({
    routeName: 'admin-messenger-queue',
    defaults:  {
        queueName: 'ALL',
    },
    clean: (values) => {
        if (![ 'default', 'failed' ].includes(values.queueName)) {
            delete values.queueName;
        }

        return values;
    },
});
const messages = ref([]);
const headings = [ 'ID', 'Queue', 'Message Class', 'Created At', 'Available At', 'Delivered At', '' ];

const gqlFilters = computed(() => {
    const f = { offset: offset.value };

    const queueNameMap = { default: 'default', failed: 'failed' };

    if (filters.value.queueName && 'ALL' !== filters.value.queueName) {
        f.queueName = queueNameMap[filters.value.queueName];
    }

    return f;
});

const { loading, onResult, onError, refetch: messagesRefetch } = useQuery(
    GetMessengerQueueMessagesQuery,
    { filters: gqlFilters },
    { debounce: 500 },
);
onResult(({ data }) => {
    if (null != data?.MessengerQueueMessages) {
        messages.value = data.MessengerQueueMessages;
        sendEvent({ type: 'LOADED' });
    } else {
        sendEvent({ type: 'ERROR' });
    }
});
onError((error) => {
    logError(error);
    sendEvent({ type: 'ERROR' });
});

const { result: messageCountResult, onResult: onCountResult, refetch: messageCountRefetch } = useQuery(
    GetMessengerQueueMessageCountQuery,
    { filters: gqlFilters },
    { debounce: 500 },
);
const messageCount = computed(() => messageCountResult.value?.MessengerQueueMessageCount ?? 0);
onCountResult(({ data }) => limitOffsetTo(data?.MessengerQueueMessageCount));

watch(loading, (isLoading) => {
    if (isLoading) {
        sendEvent({ type: 'UPDATE' });
    }
});

const shortClass = (name) => name.split('\\').at(-1);

const refresh = () => {
    sendEvent({ type: 'UPDATE' });
    messagesRefetch();
    messageCountRefetch();
};

const queueNameLabels = { default: 'Queued', failed: 'Failed' };
const queueName = (name) => queueNameLabels[name] ?? name;
</script>
