<template>
    <div class="flex items-center justify-between px-4 py-2 bg-gray-300 text-sm font-medium">
        <span>Impersonating {{ name }} ({{ email }})</span>
        <button type="button"
                class="button-link font-semibold underline text-gray-600 hover:text-gray-800"
                @click="exit">Exit Impersonation</button>
    </div>
</template>

<script setup>
import { switchUser } from '@/common/switch_user';

const props = defineProps({
    name: {
        type: String,
        required: true,
    },
    email: {
        type: String,
        required: true,
    },
    userId: {
        type: String,
        required: true,
    },
});

const exit = () => switchUser('_exit', `/switch-user/redirect?userId=${props.userId}`);
</script>
