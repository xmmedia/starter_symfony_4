<template>
    <FieldInput ref="field"
                v-model="value"
                autocomplete="off"
                input-classes="pr-8"
                input-wrapper-classes="relative flex items-center gap-x-2"
                @keydown.esc="escape">
        <!-- the suffix is the clear button -->
        <template v-for="name in passedSlots" #[name]="slotProps">
            <slot :name="name" v-bind="slotProps || {}" />
        </template>

        <template #suffix>
            <button v-if="hasValue"
                    type="button"
                    class="button-link field-button-clear"
                    aria-label="Clear"
                    @click="clear">×</button>
        </template>
    </FieldInput>
</template>

<script setup>
import { computed, useSlots, useTemplateRef } from 'vue';
import FieldInput from './field_input.vue';

const slots = useSlots();
const passedSlots = computed(() => Object.keys(slots).filter((name) => 'suffix' !== name));

const value = defineModel({
    type: [ String, Number ],
    default: null,
});

const field = useTemplateRef('field');

const hasValue = computed(() => null !== value.value && '' !== value.value);

const clear = () => {
    value.value = null;
    field.value.input.focus({ focusVisible: true });
};

// like a native search field; when it's empty, Escape does what it would (eg closes a modal)
const escape = (event) => {
    if (!hasValue.value) {
        return;
    }

    event.preventDefault();
    event.stopPropagation();
    clear();
};
</script>
