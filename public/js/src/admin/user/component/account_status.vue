<template>
    <span v-if="!props.user.active" class="badge bg-gray-100 ring-gray-300 text-gray-500">Inactive</span>
    <span v-else-if="!props.user.verified" class="badge bg-blue-100 ring-blue-300 text-blue-700">Not Verified</span>
    <span v-else class="badge bg-green-100 ring-green-300 text-green-700">Active</span>
</template>

<script setup>
const props = defineProps({
    user: {
        type: Object,
        required: true,
    },
});
</script>
