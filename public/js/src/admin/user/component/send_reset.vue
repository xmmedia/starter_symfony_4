<template>
    <button type="button" data-keep-open @click="sendReset">{{ label }}</button>
</template>

<script setup>
import { computed } from 'vue';
import { useMachine } from '@xstate/vue';
import { createMachine } from 'xstate';
import { useMutation } from '@vue/apollo-composable';
import { GraphQlErrorCodes, getGraphQlErrorCode, logUnexpectedError } from '@/common/lib';
import { AdminUserSendResetMutation } from '@/admin/queries/user.mutation.graphql';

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
    ready: 'Send Password Reset',
    sending: 'Sending Password Reset…',
    sent: 'Password Reset Sent',
};
const label = computed(() => labels[state.value.value]);

const sendReset = async () => {
    if (!state.value.matches('ready')) {
        return;
    }

    sendEvent({ type: 'SEND' });

    try {
        const { mutate: sendUserReset } = useMutation(AdminUserSendResetMutation);
        await sendUserReset({
            userId: props.userId,
        });

        sendEvent({ type: 'SENT' });

        setTimeout(() => {
            sendEvent({ type: 'RESET' });
        }, 3000);

    } catch (e) {
        if (GraphQlErrorCodes.TOO_MANY_REQUESTS === getGraphQlErrorCode(e)) {
            alert('Too many password requests have been sent. Only 1 password reset can be requested every hour. '
                + 'Please try again later.');
            sendEvent({ type: 'ERROR' });

            return;
        }

        logUnexpectedError(e);
        alert('There was a problem sending the reset. Please try again later.');

        sendEvent({ type: 'ERROR' });
    }
};
</script>
