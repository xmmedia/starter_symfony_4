<template>
    <button type="button" data-keep-open @click="toggleActive">{{ label }}</button>
</template>

<script setup>
import { computed } from 'vue';
import { createMachine } from 'xstate';
import { useMachine } from '@xstate/vue';
import { AdminUserActivateMutation } from '@/admin/queries/user.mutation.graphql';
import { logUnexpectedError } from '@/common/lib';
import { useMutation } from '@vue/apollo-composable';

const emit = defineEmits([ 'activated', 'deactivated' ]);

const props = defineProps({
    userId: {
        type: String,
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
                ACTIVATE: 'activating',
                DEACTIVATE: 'deactivating',
            },
        },
        activating: {
            on: {
                COMPLETE: 'activated',
                ERROR: 'ready',
            },
        },
        activated: {
            on: {
                RESET: 'ready',
            },
        },
        deactivating: {
            on: {
                COMPLETE: 'deactivated',
                ERROR: 'ready',
            },
        },
        deactivated: {
            on: {
                RESET: 'ready',
            },
        },
    },
});
const { snapshot: state, send: sendEvent } = useMachine(stateMachine);

const labels = {
    activating: 'Activating…',
    activated: 'Activated',
    deactivating: 'Deactivating…',
    deactivated: 'Deactivated',
};
const label = computed(() => {
    if (state.value.matches('ready')) {
        return props.active ? 'Deactivate User' : 'Activate User';
    }

    return labels[state.value.value];
});

const toggleActive = async () => {
    if (!state.value.matches('ready')) {
        return;
    }

    sendEvent({ type: props.active ? 'DEACTIVATE' : 'ACTIVATE' });

    try {
        const { mutate: sendUserActivate } = useMutation(AdminUserActivateMutation);
        await sendUserActivate({
            user: {
                userId: props.userId,
                action: props.active ? 'deactivate' : 'activate',
            },
        });

        emit(props.active ? 'deactivated' : 'activated');
        sendEvent({ type: 'COMPLETE' });

        setTimeout(() => {
            sendEvent({ type: 'RESET' });
        }, 3000);

    } catch (e) {
        logUnexpectedError(e);
        alert('There was a problem toggling the active state. Please try again later.');

        sendEvent({ type: 'ERROR' });
    }
};
</script>
