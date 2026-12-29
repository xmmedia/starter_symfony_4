<template>
    <button type="button" data-keep-open @click="sendReset">{{ label }}</button>
</template>

<script setup>
import { computed } from 'vue';
import { useMachine } from '@xstate/vue';
import { createMachine } from 'xstate';
import { useMutation } from '@vue/apollo-composable';
import { logUnexpectedError } from '@/common/lib';
import { AdminUserSendLoginLinkMutation } from '@/admin/queries/user.mutation.graphql';

const props = defineProps({
    userId: {
        type: String,
        required: true,
    },
});

const stateMachine = createMachine({
    id: 'component',
    initial: 'ready',
    states: {
        ready: {
            on: {
                SEND: 'sending',
            },
        },
        sending: {
            on: {
                SENT: 'sent',
                ERROR: 'ready',
            },
        },
        sent: {
            on: {
                RESET: 'ready',
            },
        },
    },
});
const { snapshot: state, send: sendEvent } = useMachine(stateMachine);

const labels = {
    ready: 'Send Login Link',
    sending: 'Sending Login Link…',
    sent: 'Login Link Sent',
};
const label = computed(() => labels[state.value.value]);

const sendReset = async () => {
    if (!state.value.matches('ready')) {
        return;
    }

    sendEvent({ type: 'SEND' });

    try {
        const { mutate: sendLoginLink } = useMutation(AdminUserSendLoginLinkMutation);
        const { data: { AdminUserSendLoginLink } } = await sendLoginLink({
            userId: props.userId,
        });

        if (!AdminUserSendLoginLink.success) {
            alert('There was a problem sending the link. Please try again later.');

            sendEvent({ type: 'ERROR' });

            return;
        }

        sendEvent({ type: 'SENT' });

        setTimeout(() => {
            sendEvent({ type: 'RESET' });
        }, 3000);

    } catch (e) {
        logUnexpectedError(e);
        alert('There was a problem sending the link. Please try again later.');

        sendEvent({ type: 'ERROR' });
    }
};
</script>
