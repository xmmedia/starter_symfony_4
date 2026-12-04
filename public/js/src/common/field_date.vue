<template>
    <div class="field-wrap" data-opens-on-focus>
        <slot :id="id" name="label">
            <label :for="id"><slot /></label>
        </slot>

        <FieldError v-if="v" :v="v">
            <template #required><slot name="required" /></template>
        </FieldError>

        <DatePicker :id="id" v-model="date" :config="flatpickrConfig" :disabled="disabled" />

        <div v-if="!!$slots.help" class="field-help"><slot name="help" /></div>
    </div>
</template>

<script setup>
import { createId } from '@paralleldrive/cuid2';
import { computed } from 'vue';
import DatePicker from 'vue-flatpickr-component';

const date = defineModel({
    type: String,
    default: null,
});

const props = defineProps({
    config: {
        type: Object,
        default: () => ({}),
    },
    v: {
        type: Object,
        default: null,
    },
    disabled: {
        type: Boolean,
        default: false,
    },
    id: {
        type: String,
        default: () => createId(),
    },
    /**
     * Set when it's in a modal: the calendar's drawn beside the input (flatpickr's static), as appended to the body
     * it'd be behind the dialog, which is in the browser's top layer.
     */
    inModal: {
        type: Boolean,
        default: false,
    },
});

const flatpickrConfig = computed(() => ({
    dateFormat: 'Y-m-d',
    static: props.inModal,
    ...props.config,
}));
</script>
