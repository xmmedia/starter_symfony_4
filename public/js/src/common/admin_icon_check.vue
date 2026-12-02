<template>
    <AdminIcon icon="check"
               class="record_list-icon"
               :class="active ? 'text-green-600' : 'text-gray-400'"
               width="20"
               height="20" />
</template>

<script setup>
defineProps({
    active: {
        type: Boolean,
        required: true,
    },
});
</script>
