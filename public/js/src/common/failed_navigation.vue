<template>
    <div v-if="failedNavigation"
         class="alert alert-warning fixed z-50 inset-x-4 bottom-4 shadow-lg text-gray-900"
         role="alert">
        <div>Sorry, we couldn't load the page. Please try again.</div>
        <div class="flex items-center gap-x-4 shrink-0">
            <button class="button-link" type="button" @click="tryAgain">Try again</button>
            <button class="button-link" type="button" @click="failedNavigation = null">Close</button>
        </div>
    </div>
</template>

<script setup>
import { useRouter } from 'vue-router';
import { failedNavigation } from '@/common/router_helpers';

const router = useRouter();

const tryAgain = () => {
    router.push(failedNavigation.value.fullPath);
};
</script>
