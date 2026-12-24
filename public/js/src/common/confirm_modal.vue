<template>
    <AdminModal @closed="emit('closed')">
        <template #default="{ close }">
            <LoadingSpinner v-if="working" class="p-12 text-center">
                <slot name="working" />
            </LoadingSpinner>

            <div v-else class="text-center">
                <div class="my-4">
                    <slot />
                </div>
                <slot name="additional" />
                <div class="mt-8">
                    <button :class="confirmButtonClasses"
                            :autofocus="!critical"
                            :disabled="confirmDisabled"
                            type="button"
                            @click="emit('confirm', close)"><slot name="confirm-text">{{ confirmText }}</slot></button>
                    <button class="form-action button-link"
                            :autofocus="critical"
                            type="button"
                            @click="close"><slot name="cancel-text">{{ cancelText }}</slot></button>
                </div>
            </div>
        </template>
    </AdminModal>
</template>

<script setup>
import { computed } from 'vue';

/**
 * Emits `confirm` with the modal's `close()`: the modal stays open until it's called (eg to show `working`). Cancel,
 * Escape & the backdrop close it without confirming. Show it with `v-if` & hide it on `closed`.
 */
const emit = defineEmits([ 'confirm', 'closed' ]);

const props = defineProps({
    confirmText: {
        type: String,
        default: 'Confirm',
    },
    cancelText: {
        type: String,
        default: 'Cancel',
    },
    /**
     * For a scary action (eg a delete): the confirm button is red & Cancel is focused, so Enter cancels. Otherwise the
     * confirm button is focused.
     */
    critical: {
        type: Boolean,
        default: false,
    },
    /** Disables the confirm button, eg when the message says why it can't be done. */
    confirmDisabled: {
        type: Boolean,
        default: false,
    },
    /** Shows a spinner, with the `working` slot, in place of the message & buttons. */
    working: {
        type: Boolean,
        default: false,
    },
});

const confirmButtonClasses = computed(() => {
    if (props.critical) {
        return 'button button-critical button-critical-solid';
    }

    return 'button';
});
</script>
