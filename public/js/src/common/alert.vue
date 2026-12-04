<template>
    <div class="alert" :class="`alert-${type}`" :role="role">
        <div :class="{ 'basis-full': actionBelow }"><slot /></div>
        <slot name="action" />
    </div>
</template>

<script setup>
import { computed } from 'vue';

const props = defineProps({
    type: {
        type: String,
        required: true,
        validator: (value) => [ 'success', 'info', 'warning', 'danger' ].includes(value),
    },
    actionBelow: {
        type: Boolean,
        default: false,
    },
});

const role = computed(() => ([ 'warning', 'danger' ].includes(props.type) ? 'alert' : 'status'));
</script>
