<template>
    <!-- its own space before it, so the gap's the same after an element (where Vue drops the line break) as after
         text (where it's kept & the two spaces collapse into one) -->
    {{ ' ' }}<button v-bind="$attrs"
                     :title="shown.title"
                     :aria-label="shown.title"
                     class="relative inline-flex top-0.5 ml-1"
                     :class="shown.classes"
                     type="button"
                     @click="send({ type: 'COPY', text })">
        <component :is="iconComponent" :icon="shown.icon" :class="iconClasses" />
        <span class="sr-only" role="status">{{ result?.title }}</span>
    </button>
</template>

<script>
import { fromPromise, setup } from 'xstate';

// shared by every copy button (the text comes with the COPY event)
// the result's shown for a moment, & clicking again copies again
const copyMachine = setup({
    actors: {
        copy: fromPromise(({ input }) => navigator.clipboard.writeText(input.text)),
    },
}).createMachine({
    id: 'copy',
    initial: 'idle',
    on: {
        COPY: '.copying',
    },
    states: {
        idle: {},
        copying: {
            invoke: {
                src: 'copy',
                input: ({ event }) => ({ text: event.text }),
                onDone: 'copied',
                // eg the page isn't focused, or the browser refused: expected, so it's not logged
                onError: 'failed',
            },
        },
        copied: {
            after: { 2000: 'idle' },
        },
        failed: {
            after: { 2000: 'idle' },
        },
    },
});

const results = {
    copied: { title: 'Copied', icon: 'copied', classes: 'text-green-600' },
    failed: { title: 'Couldn\'t copy', icon: 'copy', classes: 'text-red-600' },
};
</script>

<script setup>
import { computed } from 'vue';
import { useMachine } from '@xstate/vue';

defineOptions({ inheritAttrs: false });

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

const { snapshot, send } = useMachine(copyMachine);

const result = computed(() => results[snapshot.value.value]);
const shown = computed(() => result.value ?? {
    title: props.title,
    icon: 'copy',
    classes: 'text-gray-400 focus-visible:text-gray-600 hover:text-gray-600',
});
</script>
