<template>
    <div class="field-wrap">
        <slot :id="id" name="label">
            <label :for="id"><slot /></label>
        </slot>

        <FieldError v-if="v" :v="v">
            <template #required><slot name="required" /></template>
            <template #valid><slot name="valid" /></template>
        </FieldError>
        <ul v-if="tooSmall" class="field-errors" role="alert">
            <li>The file is too small. Check it's the right file.</li>
        </ul>

        <input :id="id"
               ref="input"
               type="file"
               :accept="accept"
               :class="inputClasses"
               @change="fileSelected">
        <div v-if="!!$slots.help" class="field-help"><slot name="help" /></div>

        <div v-if="file" class="mt-2">
            <template v-if="preview && url">
                <div v-if="!isNew">Existing:</div>
                <div v-if="isImage && imageError" class="text-sm italic text-gray-500">Image missing</div>
                <a v-else-if="isImage" :href="url" target="_blank" class="inline-block">
                    <img :src="url"
                         class="w-50 border border-gray-300"
                         :alt="filename"
                         @error="imageError = true">
                </a>
                <!-- eg a PDF: an icon & its name, opening it in a new tab -->
                <a v-else :href="url" target="_blank" class="inline-flex items-center gap-2">
                    <component :is="iconComponent"
                               icon="file"
                               class="size-10 shrink-0 fill-gray-500"
                               width="40"
                               height="40" />
                    <span>
                        {{ filename }}
                        <span v-if="isNew" class="block text-sm text-gray-600">{{ fileSize(file.file.size) }}</span>
                    </span>
                </a>
            </template>
            <!-- an existing file that's already saved -->
            <a v-else-if="!isNew && url" :href="url" target="_blank">{{ filename }}</a>

            <button v-if="removable" class="button-link block text-sm" type="button" @click="remove">
                × Remove
            </button>
        </div>
    </div>
</template>

<script setup>
import { computed, onBeforeUnmount, ref, useTemplateRef, watch } from 'vue';
import { createId } from '@paralleldrive/cuid2';
import { UploadableFile } from '@/common/classes/uploadableFile';
import { fileSize } from '@/common/lib';

// an UploadableFile once one's picked, or an existing file ({ file: url, originalFilename, mimeType }):
// without a mimeType, an existing file's previewed as an image
const file = defineModel({ type: Object, default: null });

const props = defineProps({
    // eg ".pdf,application/pdf"
    accept: {
        type: String,
        default: null,
    },
    // in bytes: a smaller file is likely empty or not the one they meant
    minSize: {
        type: Number,
        default: 1,
    },
    // show an image's preview, or an icon & the name for other files (eg a PDF)
    preview: {
        type: Boolean,
        default: false,
    },
    // false where there's nothing to remove it from, eg a file that's only read, not saved
    removable: {
        type: Boolean,
        default: true,
    },
    // the icon for a file that isn't an image
    iconComponent: {
        type: String,
        default: 'AdminIcon',
    },
    inputClasses: {
        type: [ String, Array, Object ],
        default: null,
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

const input = useTemplateRef('input');
const tooSmall = ref(false);
const imageError = ref(false);

const isNew = computed(() => file.value instanceof UploadableFile);
const url = computed(() => {
    if (isNew.value) {
        return file.value.url;
    }

    return file.value?.file ?? null;
});
const filename = computed(() => {
    if (isNew.value) {
        return file.value.file.name;
    }

    return file.value?.originalFilename ?? 'Existing file';
});
const isImage = computed(() => {
    if (isNew.value) {
        return file.value.isImage;
    }

    return !file.value?.mimeType || file.value.mimeType.startsWith('image/');
});

// the input's cleared when the file is, eg when the form's reset
watch(file, (value, oldValue) => {
    imageError.value = false;
    if (oldValue instanceof UploadableFile) {
        URL.revokeObjectURL(oldValue.url);
    }
    if (null === value && input.value) {
        input.value.value = '';
    }
});

onBeforeUnmount(() => {
    if (isNew.value) {
        URL.revokeObjectURL(file.value.url);
    }
});

const fileSelected = (event) => {
    const files = event.target.files;
    tooSmall.value = false;
    if (!files.length) {
        return;
    }

    if (files[0].size < props.minSize) {
        tooSmall.value = true;
        event.target.value = '';
        file.value = null;

        return;
    }

    file.value = new UploadableFile(files[0]);
};

const remove = () => {
    tooSmall.value = false;
    file.value = null;
};
</script>
