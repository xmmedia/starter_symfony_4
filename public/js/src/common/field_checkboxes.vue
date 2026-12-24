<template>
    <fieldset class="field-wrap-checkboxes">
        <legend><slot /></legend>

        <FieldError v-if="v" :v="v">
            <template #required><slot name="required" /></template>
        </FieldError>

        <div v-for="value in valuesCollection"
             :key="value.value"
             class="field-wrap-checkbox">
            <input :id="id + '-' + value.value"
                   v-model="checked"
                   type="checkbox"
                   :name="'checkboxes-' + id"
                   :value="value.value">
            <label :for="id + '-' + value.value">{{ value.label }}</label>
        </div>

        <div v-if="!!$slots.help" class="field-help"><slot name="help" /></div>
    </fieldset>
</template>

<script setup>
import { createId } from '@paralleldrive/cuid2';
import { computed } from 'vue';

const model = defineModel({ type: Array, default: null });

const props = defineProps({
    /**
     * Either:
     * [{ value: '', label: '' }, ...]
     * or
     * { value: name, ... }
     * The first is used by the component. The second is converted to the first.
     */
    values: {
        type: [ Array, Object ],
        required: true,
    },
    v: {
        type: Object,
        default: null,
    },
    id: {
        type: String,
        default: () => createId(),
    },
});

const valuesCollection = computed(() => {
    if (Array.isArray(props.values)) {
        return props.values;
    }

    return Object.keys(props.values).map((value) => {
        return {
            value,
            label: props.values[value],
        };
    });
});

// v-model only adds & removes values when it has an array
const checked = computed({
    get: () => model.value ?? [],
    set: (values) => {
        model.value = values;
    },
});
</script>
