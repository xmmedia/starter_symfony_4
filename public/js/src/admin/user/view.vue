<template>
    <Teleport to="#header-actions">
        <ActionMenu v-if="state.matches('loaded') && hasMenuActions"
                    class="action_menu-header"
                    label="More user actions">
            <SendLoginLink v-if="canEdit && user.active && user.verified" :user-id="userId" />
            <SendActivation v-if="canEdit && user.active && !user.verified" :user-id="userId" />
            <SendReset v-if="canEdit && user.active" :user-id="userId" />
            <Verify v-if="canEdit && !user.verified"
                    :user-id="userId"
                    :active="user.active"
                    :verified="user.verified"
                    @verified="user.verified = true" />
            <Activate v-if="canEdit"
                      :user-id="userId"
                      :active="user.active"
                      @activated="user.active = true"
                      @deactivated="user.active = false" />
            <Impersonate v-if="canImpersonate" :user-email="user.email" />
        </ActionMenu>
        <RouterLink v-if="state.matches('loaded') && rootStore.canEditUser(user)"
                    :to="{ name: 'admin-user-edit', params: { userId: props.userId } }"
                    class="header-action header-action-main">Edit User</RouterLink>
        <div class="header-secondary_actions">
            <button v-if="state.matches('loaded')" type="button" class="button-link" @click="refresh">Refresh</button>
            <RouterLink :to="{ name: 'admin-user' }">Return to list</RouterLink>
        </div>
    </Teleport>

    <LoadingSpinner v-if="state.matches('loading')">
        Loading user…
    </LoadingSpinner>
    <div v-else-if="state.matches('not_found')" class="text-center italic">
        <p>The user could not be found.</p>
        <p><RouterLink :to="{ name: 'admin-user' }">Return to list</RouterLink></p>
    </div>
    <div v-else-if="state.matches('error')" class="text-center italic">
        <p>There was a problem loading the user. Please try again later.</p>
        <p><RouterLink :to="{ name: 'admin-user' }">Return to list</RouterLink></p>
    </div>

    <template v-if="showView">
        <Teleport to="#header-page-title"><span>{{ user.name }}</span></Teleport>

        <LoadingSpinner v-if="state.matches('deleting')" class="my-8">
            Deleting user…
        </LoadingSpinner>
        <div v-else-if="state.matches('deleted')" class="my-8 text-center italic">
            The user has been deleted.
        </div>
        <template v-else>
            <div class="record_view-item_wrap">
                <div class="record_view-item">
                    <div class="record_view-item_label">Name</div>
                    <div class="record_view-item_value">{{ user.name }}</div>
                </div>
                <div class="record_view-item">
                    <div class="record_view-item_label">Email</div>
                    <div class="record_view-item_value">
                        <div>
                            <a :href="'mailto:' + user.email">{{ user.email }}</a>
                            <Copy :text="user.email" title="Copy email address" />
                        </div>
                        <PostmarkSuppression ref="postmarkSuppression" :email="user.email" />
                    </div>
                </div>
                <div class="record_view-item">
                    <div class="record_view-item_label">Phone Number</div>
                    <div class="record_view-item_value">
                        <template v-if="user.userData?.phoneNumber">
                            <ViewPhone :phone-number="user.userData.phoneNumber" />
                            <Copy :text="formatPhone(user.userData.phoneNumber)" title="Copy phone number" />
                        </template>
                        <span v-else class="empty-value">–</span>
                    </div>
                </div>
                <div class="record_view-item">
                    <div class="record_view-item_label">Account Status</div>
                    <div class="record_view-item_value"><AccountStatus :user="user" /></div>
                </div>
                <div class="record_view-item">
                    <div class="record_view-item_label">Email Verified</div>
                    <div class="record_view-item_value">
                        <AdminIconCheck :active="user.verified" />
                    </div>
                </div>
                <div class="record_view-item">
                    <div class="record_view-item_label">Active</div>
                    <div class="record_view-item_value">
                        <AdminIconCheck :active="user.active" />
                    </div>
                </div>
                <div class="record_view-item">
                    <div class="record_view-item_label">System Role</div>
                    <div class="record_view-item_value">
                        {{ rootStore.availableRoles[user.roles[0]] }}
                    </div>
                </div>
                <div class="record_view-item">
                    <div class="record_view-item_label">Last Login</div>
                    <div class="record_view-item_value"><LastLogin :user="user" /></div>
                </div>
                <div class="record_view-item">
                    <div class="record_view-item_label">Request Login Link</div>
                    <div class="record_view-item_value">
                        {{ requestLoginLink }}
                        <Copy :text="requestLoginLink" title="Copy login link" />
                    </div>
                </div>
            </div>

            <AuthLog ref="authLog"
                     :user-id="props.userId"
                     :email="user.email" />

            <div v-if="canEdit" class="record_view-actions">
                <AdminDelete record-desc="user" @delete="deleteUser">
                    <template #button="{ open }">
                        <button ref="link"
                                class="button button-critical text-sm"
                                type="button"
                                @click="open">
                            Delete User
                        </button>
                    </template>
                </AdminDelete>
            </div>
        </template>
    </template>
</template>

<script setup>
import { computed, ref, useTemplateRef } from 'vue';
import { createMachine } from 'xstate';
import { useMachine } from '@xstate/vue';
import { useRootStore } from '@/admin/stores/root';
import { viewWithDelete as stateMachineConfig } from '@/common/state_machines';
import { formatPhone, logUnexpectedError } from '@/common/lib';
import { useMutation, useQuery } from '@vue/apollo-composable';
import { GetUserViewQuery } from '../queries/user.query.graphql';
import { AdminUserDeleteMutation } from '../queries/user.mutation.graphql';
import { useHead } from '@unhead/vue';
import Copy from '@/common/copy.vue';
import ViewPhone from '@/common/view_phone.vue';
import AccountStatus from './component/account_status.vue';
import LastLogin from './component/last_login.vue';
import PostmarkSuppression from './component/postmark_suppression.vue';
import SendActivation from './component/send_activation.vue';
import Activate from './component/activate.vue';
import Verify from './component/verify.vue';
import SendLoginLink from './component/send_login_link.vue';
import SendReset from './component/send_reset.vue';
import Impersonate from './component/impersonate.vue';
import AuthLog from './component/auth_log.vue';
import { useRouter } from 'vue-router';

const router = useRouter();
const rootStore = useRootStore();

const props = defineProps({
    userId: {
        type: String,
        required: true,
    },
});

const stateMachine = createMachine(stateMachineConfig);
const { snapshot: state, send: sendEvent } = useMachine(stateMachine);

const user = ref(null);
const requestLoginLink = ref(null);

useHead({
    title: () => (state.value.matches('loaded') ? user.value.name + ' | ' : '') + 'Users | Admin',
});

const authLog = useTemplateRef('authLog');
const postmarkSuppression = useTemplateRef('postmarkSuppression');

const { onResult, onError, refetch } = useQuery(GetUserViewQuery, { userId: props.userId });
onResult(({ data: { User } }) => {
    if (!User) {
        sendEvent({ type: 'NOT_FOUND' });

        return;
    }

    user.value = User;
    requestLoginLink.value = `${window.location.origin}/login?magic=1&email=${encodeURIComponent(user.value.email)}`;

    sendEvent({ type: 'LOADED' });
});
onError(() => {
    sendEvent({ type: 'ERROR' });
});

const refresh = () => {
    refetch();
    authLog.value?.refresh();
    postmarkSuppression.value?.refresh();
};

const showView = computed(
    () => state.value.matches('loaded') || state.value.matches('deleting') || state.value.matches('deleted'),
);

const isImpersonating = computed(() => rootStore.user?.isImpersonating ?? false);
const canEdit = computed(() => rootStore.canEditUser(user.value));
const canImpersonate = computed(() => user.value.active && user.value.verified
    && !isImpersonating.value
    && rootStore.hasRole('ROLE_SUPER_ADMIN')
    && user.value.userId !== rootStore.user.userId);
const hasMenuActions = computed(() => canEdit.value || canImpersonate.value);

const deleteUser = async () => {
    sendEvent({ type: 'DELETE' });

    try {
        const { mutate: sendUserDelete } = useMutation(AdminUserDeleteMutation);
        await sendUserDelete({
            userId: props.userId,
        });

        sendEvent({ type: 'DELETED' });

        setTimeout(() => {
            router.push({ name: 'admin-user' });
        }, 1500);

    } catch (e) {
        logUnexpectedError(e);
        alert('There was a problem deleting the user. Please try again later.');

        sendEvent({ type: 'ERROR' });
        window.scrollTo(0, 0);
    }
};
</script>
