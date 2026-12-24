<template>
    <div class="flex justify-between w-full">
        <button type="button"
                :class="{ 'bg-gray-800' : open }"
                class="button-link sidebar_nav-link"
                @click.stop="toggleMenu">
            <MenuLink :label="label" :icon="icon" :has-subnav="true" />
        </button>

        <div ref="submenu"
             :class="{ 'sidebar_nav-submenu-wrap-open' : open }"
             class="sidebar_nav-submenu-wrap">
            <div class="sidebar_nav-submenu_header">{{ label }}</div>
            <ul class="h-full pt-2 pl-0 overflow-y-scroll list-none">
                <li v-for="(route, anchor) in items" :key="route" class="mb-1">
                    <RouterLink :to="{ name: route }"
                                class="sidebar_nav-link block px-4 py-2 hover:bg-blue-800 ring-offset-gray-800"
                                @click="menuStore.closeAllMenus()">
                        {{ anchor }}
                    </RouterLink>
                </li>
            </ul>
        </div>
    </div>
</template>

<script setup>
import { computed, onBeforeUnmount, useTemplateRef, watch } from 'vue';
import { useMenuStore } from '@/admin/stores/menu';
import { createId } from '@paralleldrive/cuid2';
import MenuLink from './link.vue';

const menuStore = useMenuStore();

defineProps({
    label: {
        type: String,
        required: true,
    },
    items: {
        type: Object,
        required: true,
    },
    icon: {
        type: String,
        required: true,
    },
});

const id = createId();
const submenu = useTemplateRef('submenu');

// only one can be open at a time
const open = computed(() => id === menuStore.subNavOpen);

const toggleMenu = () => {
    if (open.value) {
        menuStore.subNavClosed();
    } else {
        menuStore.subNavOpened(id);
    }
};

const htmlClick = (e) => {
    if (!submenu.value.contains(e.target)) {
        menuStore.subNavClosed();
    }
};
const removeClickListener = () => {
    document.documentElement.removeEventListener('click', htmlClick);
};

watch(open, (isOpen) => {
    if (isOpen) {
        document.documentElement.addEventListener('click', htmlClick);
    } else {
        removeClickListener();
    }
});
onBeforeUnmount(removeClickListener);
</script>
