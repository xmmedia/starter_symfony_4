<template>
    <button :title="title"
            class="relative inline-flex top-0.5 ml-1 text-gray-400 focus-visible:text-gray-600 hover:text-gray-600"
            type="button"
            @click="copy">
        <component :is="iconComponent" icon="copy" :class="iconClasses" />
    </button>
</template>

<script setup>
const props = defineProps({
    text: {
        type: String,
        required: true,
    },
    title: {
        type: String,
        default: 'Copy',
    },
    iconClasses: {
        type: [ String, Array ],
        default: 'size-4 fill-current',
    },
    iconComponent: {
        type: String,
        default: 'AdminIcon',
    },
});

const copy = () => {
    navigator.clipboard.writeText(props.text);
};
</script>
