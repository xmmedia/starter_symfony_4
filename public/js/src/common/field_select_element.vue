<template>
    <select :id="id"
            ref="select"
            v-focus="autofocus"
            :disabled="disabled"
            :inert="inert"
            :required="required"
            :class="selectClasses"
            @change="value = $event.target.value">
        <option v-if="!hideDefaultOption" value="" :selected="null === value" :disabled="selectOneDisabled">
            <slot name="default-option">– Select one –</slot>
        </option>
        <template v-for="_value in valuesCollection" :key="_value.options ? `group-${_value.label}` : _value.value">
            <optgroup v-if="_value.options" :label="_value.label">
                <option v-for="_option in _value.options"
                        :key="_option.value"
                        :value="_option.value"
                        :selected="_option.value === value">{{ _option.label }}</option>
            </optgroup>
            <option v-else :value="_value.value" :selected="_value.value === value">{{ _value.label }}</option>
        </template>
    </select>
</template>

<script setup>
import { computed, useTemplateRef, watch } from 'vue';

const value = defineModel({ type: [ String, Number ], default: null });
const select = useTemplateRef('select');
defineExpose({
    field: select,
});

const props = defineProps({
    /**
     * Either:
     * [{ value: '', label: '' }, ...]
     * (an item can be a group instead: { label: '', options: [{ value: '', label: '' }, ...] })
     * or
     * { value: name, ... }
     * or
     * [ value, value, ... ]
     * The first is used by the component. The second and third are converted to the first.
     */
    values: {
        type: [ Array, Object ],
        required: true,
    },
    autofocus: {
        type: Boolean,
        default: false,
    },
    disabled: {
        type: Boolean,
        default: false,
    },
    inert: {
        type: Boolean,
        default: false,
    },
    required: {
        type: Boolean,
        default: false,
    },
    hideDefaultOption: {
        type: Boolean,
        default: false,
    },
    selectOneDisabled: {
        type: Boolean,
        default: true,
    },
    selectClasses: {
        type: [ String, Array, Object ],
        default: null,
    },
    id: {
        type: String,
        default: null,
    },
});

const valuesCollection = computed(() => {
    if (Array.isArray(props.values)) {
        if (typeof props.values[0] === 'string' || typeof props.values[0] === 'number') {
            return props.values.map((value) => {
                return {
                    value,
                    label: value,
                };
            });
        }

        return props.values;
    }

    return Object.keys(props.values).map((value) => {
        return {
            value,
            label: props.values[value],
        };
    });
});

// an option added once the select's there (eg once its values load) doesn't become the shown one, even when it's the
// value: the browser keeps showing the one it picked. So show the value again whenever the options change
watch(valuesCollection, () => {
    if (null === value.value || !select.value) {
        return;
    }
    const option = [ ...select.value.options ].find((_option) => _option.value === String(value.value));
    if (option) {
        option.selected = true;
    }
}, { flush: 'post' });
</script>
