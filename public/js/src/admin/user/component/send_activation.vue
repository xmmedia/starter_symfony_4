<template>
    <button type="button" data-keep-open @click="sendActivation">{{ label }}</button>
</template>

<script setup>
import { computed } from 'vue';
import { useMachine } from '@xstate/vue';
import { createMachine } from 'xstate';
import { useMutation } from '@vue/apollo-composable';
import { GraphQlErrorCodes, getGraphQlErrorCode, logUnexpectedError } from '@/common/lib';
import { AdminUserSendActivationMutation } from '@/admin/queries/user.mutation.graphql';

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
    ready: 'Resend Activation Email',
    sending: 'Sending Activation Email…',
    sent: 'Activation Email Sent',
};
const label = computed(() => labels[state.value.value]);

const sendActivation = async () => {
    if (!state.value.matches('ready')) {
        return;
    }

    sendEvent({ type: 'SEND' });

    try {
        const { mutate: sendUserActivation } = useMutation(AdminUserSendActivationMutation);
        await sendUserActivation({
            userId: props.userId,
        });

        sendEvent({ type: 'SENT' });

        setTimeout(() => {
            sendEvent({ type: 'RESET' });
        }, 3000);

    } catch (e) {
        if (GraphQlErrorCodes.TOO_MANY_REQUESTS === getGraphQlErrorCode(e)) {
            alert('Too many activation links have been sent. Only 1 link can be sent every hour. '
                + 'Please try again later.');
            sendEvent({ type: 'ERROR' });

            return;
        }

        logUnexpectedError(e);
        alert('There was a problem sending the activation link. Please try again later.');

        sendEvent({ type: 'ERROR' });
    }
};
</script>
