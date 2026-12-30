<template>
    <button type="button" @click="switchUser(userEmail)">Impersonate User</button>
</template>

<script setup>
import { switchUser } from '@/common/switch_user';

defineProps({
    userEmail: {
        type: String,
        required: true,
    },
});
</script>
