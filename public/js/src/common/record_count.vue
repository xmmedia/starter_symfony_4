<template>
    <div class="record_list-record_count">
        Showing {{ count.toLocaleString() }}<template v-if="hasTotal"> of {{ total.toLocaleString() }}</template>
        {{ pluralize(noun, hasTotal ? total : count) }}
    </div>
</template>

<script setup>
import { computed } from 'vue';
import { pluralize } from '@/common/lib';

const props = defineProps({
    // how many are shown
    count: {
        type: Number,
        required: true,
    },
    // how many there are on every page, for a paginated list: left out while it's loading
    total: {
        type: Number,
        default: null,
    },
    // singular, eg "tax"
    noun: {
        type: String,
        required: true,
    },
});

const hasTotal = computed(() => null !== props.total && undefined !== props.total);
</script>
