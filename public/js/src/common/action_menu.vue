<template>
    <div class="action_menu">
        <button ref="button"
                type="button"
                class="action_menu-button"
                :popovertarget="menuId"
                :style="{ anchorName }"
                :aria-label="label"
                :title="label"
                @pointerdown="openedByPointer = true"
                @keydown="openedByPointer = false">
            <AdminIcon icon="dots" class="action_menu-icon" />
        </button>
        <div :id="menuId"
             ref="menu"
             class="action_menu-menu"
             :style="{ positionAnchor: anchorName }"
             tabindex="-1"
             popover
             @toggle="toggled"
             @click="close"
             @keydown.down.prevent="moveFocus(1)"
             @keydown.up.prevent="moveFocus(-1)">
            <slot />
        </div>
    </div>
</template>

<script setup>
import { ref, useId, useTemplateRef } from 'vue';

defineProps({
    label: {
        type: String,
        default: 'More actions',
    },
});

const menuId = useId();
const anchorName = `--${menuId}`;
const button = useTemplateRef('button');
const menu = useTemplateRef('menu');
const openedByPointer = ref(false);

const focusableItems = () => [ ...menu.value.querySelectorAll('a[href], button:not(:disabled)') ];

const toggled = (e) => {
    if ('open' !== e.newState) {
        return;
    }

    markFlips();

    // keyboard users start on the first item; with a mouse, focus the menu so the arrows still work
    if (openedByPointer.value) {
        menu.value.focus();
    } else {
        focusableItems()[0]?.focus();
    }
};

// which way the browser flipped the menu to fit (position-try-fallbacks), so the arrow can follow (action_menu.css)
// @todo switch to container-type: anchored & @container anchored(fallback: …) once Lightning CSS can parse it
//  (parcel-bundler/lightningcss#1218) & Firefox & Safari support it
const markFlips = () => {
    const buttonRect = button.value.getBoundingClientRect();
    const menuRect = menu.value.getBoundingClientRect();

    menu.value.toggleAttribute('data-flip-block', menuRect.top < buttonRect.top);
    menu.value.toggleAttribute(
        'data-flip-inline',
        menuRect.left + menuRect.width / 2 > buttonRect.left + buttonRect.width / 2,
    );
};

// an item with data-keep-open leaves the menu open, so it can show its progress (eg "Sending…")
const close = (e) => {
    const item = e.target.closest('a, button');
    if (item && !item.hasAttribute('data-keep-open')) {
        menu.value.hidePopover();
    }
};

const moveFocus = (direction) => {
    const items = focusableItems();
    const current = items.indexOf(document.activeElement);

    if (-1 === current) {
        items.at(direction > 0 ? 0 : -1)?.focus();

        return;
    }

    items[(current + direction + items.length) % items.length].focus();
};
</script>
