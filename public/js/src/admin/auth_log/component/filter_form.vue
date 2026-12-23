<template>
    <form class="form-wrap w-full max-w-7xl" method="post" @submit.prevent>
        <div class="flex flex-col md:flex-row md:flex-wrap gap-x-8">
            <FieldSelect v-model="filters.dateRange"
                         :values="dateRangeOptions"
                         :hide-default-option="true">
                Date
                <template v-if="dateRangeLabel" #help>{{ dateRangeLabel }}</template>
            </FieldSelect>
            <div v-if="'CUSTOM' === filters.dateRange" class="field-wrap">
                <label :for="dateRangeInputId">Custom Range</label>
                <input :id="dateRangeInputId"
                       ref="dateRangeInputRef"
                       type="text"
                       readonly
                       placeholder="Select range…"
                       autocomplete="off"
                       class="w-56 max-w-full" />
            </div>
            <FieldFilter v-model="filters.q" placeholder="Search by email…">
                Email
            </FieldFilter>
            <FieldRadios v-model="filters.eventType" :values="filterValues" :pills="true">
                Type
            </FieldRadios>
        </div>
        <ul class="form-extra_actions">
            <li>
                <button type="button" class="form-action button-link" @click="$emit('reset')">Reset</button>
            </li>
        </ul>
    </form>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, useTemplateRef, watch } from 'vue';
import Flatpickr from 'flatpickr';
import { createId } from '@paralleldrive/cuid2';
import FieldFilter from '@/common/field_filter.vue';
import FieldRadios from '@/common/field_radios.vue';
import FieldSelect from '@/common/field_select.vue';

defineEmits([ 'reset' ]);

const filters = defineModel({ type: Object, required: true });

/* eslint-disable @stylistic/no-multi-spaces */
const filterValues = [
    { value: 'ALL',           label: 'All' },
    { value: 'login',         label: 'Successful' },
    { value: 'login_failed',  label: 'Failed' },
    { value: 'impersonation', label: 'Impersonation' },
];

const dateRangeOptions = [
    { value: 'ALL',        label: 'All Time' },
    { value: 'LAST_HOUR',  label: 'Last Hour' },
    { value: 'LAST_24H',   label: 'Last 24 Hours' },
    { value: 'LAST_WEEK',  label: 'Last Week' },
    { value: 'LAST_MONTH', label: 'Last Month' },
    { value: 'CUSTOM',     label: 'Custom…' },
];
/* eslint-enable @stylistic/no-multi-spaces */

const dateRangeInputRef = useTemplateRef('dateRangeInputRef');
const dateRangeInputId = createId();
let flatpickrInstance = null;

const handleDateRangeChange = (selectedDates) => {
    if (2 === selectedDates.length) {
        filters.value.customDateFrom = Flatpickr.formatDate(selectedDates[0], 'Y-m-d');
        filters.value.customDateTo = Flatpickr.formatDate(selectedDates[1], 'Y-m-d');
    } else {
        filters.value.customDateFrom = null;
        filters.value.customDateTo = null;
    }
};

const initFlatpickr = () => {
    flatpickrInstance = Flatpickr(dateRangeInputRef.value, {
        mode: 'range',
        dateFormat: 'Y-m-d',
        defaultDate: [ filters.value.customDateFrom, filters.value.customDateTo ].filter(Boolean),
        onChange: handleDateRangeChange,
    });
};

const dateRangeLabel = computed(() => {
    const fmtDateTime = (d) => {
        const date = d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
        const time = d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', hour12: false });

        return `${date} at ${time}`;
    };
    const now = new Date();

    switch (filters.value.dateRange) {
        case 'LAST_HOUR':
            return `${fmtDateTime(new Date(Date.now() - 60 * 60 * 1000))} – ${fmtDateTime(now)}`;
        case 'LAST_24H':
            return `${fmtDateTime(new Date(Date.now() - 24 * 60 * 60 * 1000))} – ${fmtDateTime(now)}`;
        case 'LAST_WEEK':
            return `${fmtDateTime(new Date(Date.now() - 7 * 24 * 60 * 60 * 1000))} – ${fmtDateTime(now)}`;
        case 'LAST_MONTH':
            return `${fmtDateTime(new Date(Date.now() - 30 * 24 * 60 * 60 * 1000))} – ${fmtDateTime(now)}`;
        default:
            return null;
    }
});

onMounted(() => {
    if ('CUSTOM' === filters.value.dateRange) {
        nextTick(initFlatpickr);
    }
});

onBeforeUnmount(() => {
    flatpickrInstance?.destroy();
});

watch(() => filters.value.dateRange, async (newValue) => {
    if ('CUSTOM' === newValue) {
        await nextTick();
        initFlatpickr();
    } else {
        flatpickrInstance?.destroy();
        flatpickrInstance = null;
        filters.value.customDateFrom = null;
        filters.value.customDateTo = null;
    }
});
// eg the back button returning to another range. While one's being picked, there's only its first date
watch(() => [ filters.value.customDateFrom, filters.value.customDateTo ], (dates) => {
    if (dates.every(Boolean)) {
        flatpickrInstance?.setDate(dates);
    }
});
</script>
