<template>
    <template v-if="props.user.loginCount > 0">
        <LocalTime v-if="props.user.lastLogin" :datetime="props.user.lastLogin" />
        <span class="badge ml-2 bg-gray-200 ring-gray-300 text-gray-700" :title="title">
            {{ props.user.loginCount.toLocaleString() }}
            <span class="sr-only">{{ 1 === props.user.loginCount ? 'login' : 'logins' }}</span>
        </span>
    </template>
    <span v-else class="empty-value">Never logged in</span>
</template>

<script setup>
import { computed } from 'vue';

const props = defineProps({
    user: {
        type: Object,
        required: true,
    },
});

const title = computed(() => {
    const times = 1 === props.user.loginCount ? 'time' : 'times';

    return `Logged in ${props.user.loginCount.toLocaleString()} ${times}`;
});
</script>
