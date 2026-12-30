<template>
    <Teleport to="#header-actions">
        <div class="header-secondary_actions">
            <RouterLink :to="{ name: 'admin-auth-log' }">Return to list</RouterLink>
        </div>
    </Teleport>

    <LoadingSpinner v-if="state.matches('loading')">
        Loading…
    </LoadingSpinner>
    <div v-else-if="state.matches('not_found')" class="text-center italic">
        <p>The record could not be found.</p>
        <p><RouterLink :to="{ name: 'admin-auth-log' }">Return to list</RouterLink></p>
    </div>
    <div v-else-if="state.matches('error')" class="text-center italic">
        <p>There was a problem loading this record. Please try again later.</p>
        <p><RouterLink :to="{ name: 'admin-auth-log' }">Return to list</RouterLink></p>
    </div>

    <template v-if="state.matches('loaded')">
        <Teleport to="#header-page-title">
            <span><EventTypeLabel :event-type="authLog.eventType" /></span>
        </Teleport>

        <div class="record_view-item_wrap">
            <div class="record_view-item">
                <div class="record_view-item_label">Date/Time</div>
                <div class="record_view-item_value">
                    <LocalTime :datetime="authLog.occurredAt" />
                </div>
            </div>
            <div class="record_view-item">
                <div class="record_view-item_label">Event</div>
                <div class="record_view-item_value">
                    <EventTypeLabel :event-type="authLog.eventType" />
                </div>
            </div>
            <div class="record_view-item">
                <div class="record_view-item_label">User</div>
                <div class="record_view-item_value">
                    <RouterLink v-if="authLog.user"
                                :to="{ name: 'admin-user-view', params: { userId: authLog.user.userId } }">
                        {{ authLog.user.email }}
                    </RouterLink>
                    <template v-else-if="isImpersonation(authLog)">Deleted user</template>
                    <template v-else-if="authLog.email">{{ authLog.email }}</template>
                    <span v-else class="empty-value">–</span>
                </div>
            </div>
            <div v-if="isImpersonation(authLog)" class="record_view-item">
                <div class="record_view-item_label">Impersonated User</div>
                <div class="record_view-item_value">
                    <RouterLink v-if="authLog.impersonatedUser"
                                :to="{
                                    name: 'admin-user-view',
                                    params: { userId: authLog.impersonatedUser.userId },
                                }">{{ authLog.impersonatedUser.email }}</RouterLink>
                    <template v-else>{{ authLog.email ?? 'Deleted user' }}</template>
                </div>
            </div>
            <div class="record_view-item">
                <div class="record_view-item_label">
                    IP Address
                    <Copy :text="authLog.ipAddress" title="Copy IP address" />
                </div>
                <div class="record_view-item_value">{{ authLog.ipAddress }}</div>
            </div>
            <div class="record_view-item">
                <div class="record_view-item_label">User Agent</div>
                <div class="record_view-item_value">
                    <template v-if="authLog.userAgent">
                        <template v-if="authLog.parsedUserAgent?.summary">
                            {{ authLog.parsedUserAgent?.summary }}
                        </template>
                        <span v-else class="empty-value">–</span>
                        <div class="mt-1 text-sm text-gray-500 break-all">{{ authLog.userAgent }}</div>
                    </template>
                    <span v-else class="empty-value">–</span>
                </div>
            </div>
            <div v-if="authLog.route" class="record_view-item">
                <div class="record_view-item_label">Route</div>
                <div class="record_view-item_value">{{ authLog.route }}</div>
            </div>
            <div class="record_view-item">
                <div class="record_view-item_label">Error</div>
                <div class="record_view-item_value">
                    <template v-if="authLog.errorMessage">{{ authLog.errorMessage }}</template>
                    <span v-else class="empty-value">–</span>
                </div>
            </div>
        </div>
    </template>
</template>

<script setup>
import { ref } from 'vue';
import EventTypeLabel from './component/event_type_label.vue';
import Copy from '@/common/copy.vue';
import { isImpersonation } from './impersonation';
import { createMachine } from 'xstate';
import { useMachine } from '@xstate/vue';
import { useQuery } from '@vue/apollo-composable';
import { view as stateMachineConfig } from '@/common/state_machines';
import { GetAuthLogQuery } from '@/admin/queries/auth_log.query.graphql';
import { logError } from '@/common/lib';

const props = defineProps({
    authLogId: {
        type: String,
        required: true,
    },
});

const stateMachine = createMachine(stateMachineConfig);
const { snapshot: state, send: sendEvent } = useMachine(stateMachine);

const authLog = ref(null);

const { onResult, onError } = useQuery(GetAuthLogQuery, { authLogId: props.authLogId });
onResult(({ data }) => {
    if (!data?.AuthLog) {
        sendEvent({ type: 'NOT_FOUND' });

        return;
    }

    authLog.value = data.AuthLog;
    sendEvent({ type: 'LOADED' });
});
onError((error) => {
    logError(error);
    sendEvent({ type: 'ERROR' });
});
</script>
