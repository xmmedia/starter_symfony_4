<template>
    <button v-if="(!verified && active) || !state.matches('ready')"
            type="button"
            data-keep-open
            @click="verify">{{ label }}</button>
</template>

<script setup>
import { computed } from 'vue';
import { createMachine } from 'xstate';
import { useMachine } from '@xstate/vue';
import { AdminUserVerifyMutation } from '@/admin/queries/user.mutation.graphql';
import { logUnexpectedError } from '@/common/lib';
import { useMutation } from '@vue/apollo-composable';

const emit = defineEmits([ 'verified' ]);

const props = defineProps({
    userId: {
        type: String,
        required: true,
    },
    verified: {
        type: Boolean,
        required: true,
    },
    active: {
        type: Boolean,
        required: true,
    },
});

const stateMachine = createMachine({
    id: 'component',
    initial: 'ready',
    states: {
        ready: {
            on: {
                VERIFY: 'verifying',
            },
        },
        verifying: {
            on: {
                COMPLETE: 'verified',
                ERROR: 'ready',
            },
        },
        verified: {
            on: {
                RESET: 'ready',
            },
        },
    },
});
const { snapshot: state, send: sendEvent } = useMachine(stateMachine);

const labels = {
    ready: 'Manually Verify User',
    verifying: 'Verifying…',
    verified: 'Verified',
};
const label = computed(() => labels[state.value.value]);

const verify = async () => {
    if (!state.value.matches('ready')) {
        return;
    }

    sendEvent({ type: 'VERIFY' });

    try {
        const { mutate: sendUserVerify } = useMutation(AdminUserVerifyMutation);
        await sendUserVerify({
            userId: props.userId,
        });

        emit('verified');
        sendEvent({ type: 'COMPLETE' });

        setTimeout(() => {
            sendEvent({ type: 'RESET' });
        }, 3000);

    } catch (e) {
        logUnexpectedError(e);
        alert('There was a problem verifying the user. Please try again later.');

        sendEvent({ type: 'ERROR' });
    }
};
</script>
