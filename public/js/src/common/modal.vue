<template>
    <dialog ref="dialog"
            class="modal"
            :closedby="closedBy"
            @close="closed"
            @cancel="cancel"
            @click.self="backdropClicked"
            @submit.stop>
        <!-- rendered where it's used, so it can be in the page's form: a form in it mustn't submit the page's too -->
        <div :class="contentClass">
            <div v-if="props.showClose" :class="closeButtonWrapClass">
                <button :class="closeButtonClass" type="button" @click="close">×</button>
            </div>

            <div class="p-6">
                <slot :close="close" />
            </div>
        </div>
    </dialog>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, useTemplateRef } from 'vue';

const emit = defineEmits([ 'before-open', 'opened', 'before-close', 'closed' ]);

const props = defineProps({
    contentClass: {
        type: String,
        default: 'modal-content',
    },
    closeButtonWrapClass: {
        type: String,
        default: 'modal-close',
    },
    closeButtonClass: {
        type: String,
        default: 'button-link modal-close-button',
    },
    showClose: {
        type: Boolean,
        default: true,
    },
    clickToClose: {
        type: Boolean,
        default: true,
    },
    escapeToClose: {
        type: Boolean,
        default: true,
    },
});

const dialog = useTemplateRef('dialog');

// the browser closes it on a click on the backdrop, but not on a drag from the content that ends there
const supportsClosedBy = 'closedBy' in HTMLDialogElement.prototype;
const closedBy = computed(() => {
    if (props.clickToClose) {
        return 'any';
    }
    if (props.escapeToClose) {
        return 'closerequest';
    }

    return 'none';
});

onMounted(() => {
    emit('before-open');

    nextTick(() => {
        dialog.value.showModal();
        focus();
        emit('opened');
    });
});
onBeforeUnmount(() => {
    close();
});

const close = () => {
    emit('before-close');

    if (dialog.value.requestClose) {
        dialog.value.requestClose();
    } else {
        dialog.value.close();
    }

    closed();
};

// the browser focuses the first thing it can, the ×, so focus the one with autofocus (eg Cancel on a scary action),
// the first field, or the main button. A date picker or multiselect opens when it's focused, covering the form (&
// they're usually filled in), so when the first field's one, it's the button. Focus moved by code after a click doesn't
// match :focus-visible, so it wouldn't show what has it. A modal that shows a spinner first calls focus() once loaded
const pickers = '.flatpickr-input, .multiselect, [data-opens-on-focus]';
const textFields = 'input:not([type="checkbox"], [type="radio"]), textarea';
const actions = '[type="submit"], .button';

// skips ones in a modal opened from this one
const find = (selector) => [ ...dialog.value.querySelectorAll(selector) ]
    .find((el) => el.closest('dialog') === dialog.value && !el.disabled && el.checkVisibility());

const focusTarget = () => {
    const autofocus = find('[autofocus]');
    if (autofocus) {
        return autofocus;
    }

    const field = find(`${textFields}, select, ${pickers}`);
    if (field && !field.matches(pickers)) {
        return field;
    }

    return find(actions);
};

const focus = () => {
    const target = focusTarget();
    if (!target) {
        return;
    }

    // the browser's already focused one with autofocus, & focusing it again wouldn't show it. Text fields always show
    // it, & blurring one would run its blur handlers (eg validation)
    if (document.activeElement === target && !target.matches(textFields)) {
        target.blur();
    }
    // the button's often at the bottom of a long form: leave it scrolled to the top
    target.focus({ focusVisible: true, preventScroll: target.matches(actions) });
};

// Escape: browsers only let the first one be prevented, so a second in a row still closes it
const cancel = (event) => {
    if (!props.escapeToClose) {
        event.preventDefault();
    }
};

// for browsers without closedby (Safari)
const backdropClicked = () => {
    if (!supportsClosedBy && props.clickToClose) {
        close();
    }
};

// eg to open it again when it's closed by a second Escape
const open = () => {
    if (!dialog.value.open) {
        dialog.value.showModal();
        focus();
    }
};

defineExpose({ open, focus });

// close() & the dialog's close event both call it, so it's only sent once per close
let closedTimer = null;
const closed = () => {
    if (closedTimer) {
        return;
    }

    closedTimer = setTimeout(() => {
        closedTimer = null;
        emit('closed');
    }, 1000); // time matches the CSS dialog + bg animation duration + extra buffer
};
</script>
