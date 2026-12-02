<template>
    <!-- hidden while the maintenance modal's showing -->
    <template v-if="!maintenance">
        <Modal v-if="inSession({ signedOut: 'modal' })"
               :show-close="false"
               :click-to-close="false"
               :escape-to-close="false"
               @closed="dismiss('DISMISS_SIGNED_OUT')">
            <div class="max-w-md text-center">
                <div class="text-lg font-semibold">You've been signed out</div>
                <p>
                    Your session has ended, either because it expired or you signed out in another window.
                    Sign in again in a new tab, then come back here to carry on where you left off.
                </p>
                <p v-if="snapshot.context.stillSignedOut" class="font-semibold">You're still signed out.</p>
                <div class="mt-8">
                    <a :href="loginUrl" target="_blank" class="button">Sign in</a>
                    <button class="form-action button-link" type="button" @click="send({ type: 'CHECK' })">
                        Continue
                    </button>
                </div>
            </div>
        </Modal>

        <!-- shown if they dismiss the modal while still signed out -->
        <div v-else-if="inSession({ signedOut: 'banner' })"
             class="alert alert-warning fixed z-50 items-center gap-x-4 inset-x-4 bottom-4 shadow-lg text-gray-900"
             role="alert">
            <div>You've been signed out. Sign in again to continue.</div>
            <div class="flex items-center gap-x-4 shrink-0">
                <a :href="loginUrl" target="_blank" class="button">Sign in</a>
                <button class="button-link" type="button" @click="send({ type: 'CHECK' })">Continue</button>
            </div>
        </div>

        <Modal v-else-if="inSession({ warning: 'shown' })" @closed="dismiss('DISMISS_WARNING')">
            <div class="max-w-md text-center">
                <!-- positioned against .modal-content, so it sits along the top edge -->
                <div class="absolute inset-x-0 top-0 h-1.5 overflow-hidden bg-gray-700 rounded-t-lg"
                     role="progressbar"
                     aria-label="Time left before you're signed out"
                     aria-valuemin="0"
                     :aria-valuemax="WARNING_SECONDS"
                     :aria-valuenow="secondsLeft"
                     :aria-valuetext="countdown">
                    <div class="h-full bg-blue-500 transition-[width] duration-1000 ease-linear"
                         :style="{ width: progress + '%' }" />
                </div>
                <div class="text-lg font-semibold">Your session is about to expire</div>
                <p>You'll be signed out in {{ countdown }}</p>
                <div class="mt-8">
                    <button type="button" class="button" @click="send({ type: 'EXTEND' })">
                        Keep me signed in
                    </button>
                    <a :href="logoutUrl" class="form-action button-link">Sign out now</a>
                </div>
            </div>
        </Modal>
    </template>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { useMachine } from '@xstate/vue';
import Modal from '@/common/modal.vue';
import { logoutUrl } from '@/common/csrf';
import { maintenance } from '@/common/maintenance';
import { onSignedOut, useSessionStore } from '@/common/session';
import { sessionMachine, WARNING_SECONDS } from '@/common/session_machine';

const rootStore = useSessionStore();
const route = useRoute();

// the sign in page skips to the password step when it's given the email.
// Not when impersonating: they need to sign in as themselves.
// The sign in tab goes to the page they're on, so they can carry on in either.
const loginUrl = computed(() => {
    const params = new URLSearchParams({ _target_path: route.fullPath });

    if (rootStore.loggedIn && !rootStore.user.isImpersonating) {
        params.set('email', rootStore.user.email);
    }

    return '/login?' + params;
});

const { snapshot, send } = useMachine(sessionMachine, { input: { userId: rootStore.user?.userId ?? null } });

const inSession = (value) => snapshot.value.matches({ session: value });

// a modal's closed when it's hidden for maintenance too, which isn't them dismissing it
const dismiss = (type) => {
    if (!maintenance.value) {
        send({ type });
    }
};

const now = ref(Date.now());
const secondsLeft = computed(() => {
    return Math.max(0, Math.ceil((snapshot.value.context.expiresAt - now.value) / 1000));
});
const countdown = computed(() => {
    return Math.floor(secondsLeft.value / 60) + ':' + String(secondsLeft.value % 60).padStart(2, '0');
});
const progress = computed(() => Math.min(100, (secondsLeft.value / WARNING_SECONDS) * 100));

let countdownTimer = null;
watch(
    () => [ inSession('warning'), snapshot.value.context.expiresAt ],
    ([ warning ]) => {
        clearInterval(countdownTimer);

        if (warning) {
            now.value = Date.now();
            countdownTimer = setInterval(() => {
                now.value = Date.now();
            }, 1000);
        }
    },
);

// in setup, as a child's request can be held before this has mounted
const removeSignedOutListener = onSignedOut(() => send({ type: 'SIGNED_OUT' }));

// the session may have expired during the maintenance, as nothing could extend it
watch(maintenance, (details, previous) => {
    if (null === details && null !== previous && rootStore.loggedIn) {
        send({ type: 'CHECK' });
    }
});

// check when they come back to the window so they know before they start working
const returned = () => {
    if ('visible' !== document.visibilityState) {
        return;
    }

    // maintenance.vue checks during it & the session's checked once it's over
    if (!rootStore.loggedIn || maintenance.value) {
        return;
    }

    send({ type: 'RETURNED' });
};

onMounted(() => {
    if (rootStore.loggedIn) {
        send({ type: 'CHECK' });
    }

    window.addEventListener('focus', returned);
    document.addEventListener('visibilitychange', returned);
});
onBeforeUnmount(() => {
    clearInterval(countdownTimer);
    removeSignedOutListener();
    window.removeEventListener('focus', returned);
    document.removeEventListener('visibilitychange', returned);
});
</script>
