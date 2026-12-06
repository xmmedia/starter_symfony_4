import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { faker } from '@faker-js/faker';
import FieldFile from '@/common/field_file.vue';
import { UploadableFile } from '@/common/classes/uploadableFile';

const mountField = (props = {}, options = {}) => {
    const wrapper = mount(FieldFile, {
        props: {
            modelValue: null,
            'onUpdate:modelValue': (modelValue) => wrapper.setProps({ modelValue }),
            ...props,
        },
        global: { stubs: { AdminIcon: true } },
        ...options,
    });

    return wrapper;
};

// a File of the given size in bytes
const makeFile = (size = 2048, type = 'application/pdf', name = faker.system.fileName()) => {
    return new File([ new Uint8Array(size) ], name, { type });
};

// jsdom's file inputs can't be given files, so set them as the browser would
const select = async (wrapper, files) => {
    const input = wrapper.get('input[type="file"]');
    Object.defineProperty(input.element, 'files', { value: files, configurable: true });
    await input.trigger('change');
};

describe('FieldFile', () => {
    // jsdom has no object URLs
    beforeEach(() => {
        URL.createObjectURL = vi.fn(() => 'blob:' + faker.string.uuid());
        URL.revokeObjectURL = vi.fn();
    });

    afterEach(() => {
        delete URL.createObjectURL;
        delete URL.revokeObjectURL;
    });

    it('links the label to the input & passes accept', () => {
        const wrapper = mountField({ accept: '.pdf,application/pdf' }, { slots: { default: 'Document' } });
        const input = wrapper.get('input[type="file"]');

        expect(wrapper.get('label').attributes('for')).toBe(input.attributes('id'));
        expect(input.attributes('accept')).toBe('.pdf,application/pdf');
    });

    it('sets the model to the selected file', async () => {
        const file = makeFile();
        const wrapper = mountField();

        await select(wrapper, [ file ]);

        expect(wrapper.props('modelValue')).toBeInstanceOf(UploadableFile);
        expect(wrapper.props('modelValue').file).toBe(file);
    });

    it('ignores a change with no file', async () => {
        const wrapper = mountField();

        await select(wrapper, []);

        expect(wrapper.emitted('update:modelValue')).toBeUndefined();
    });

    it('rejects a file that\'s too small', async () => {
        const wrapper = mountField({ minSize: 1000 });

        await select(wrapper, [ makeFile(10) ]);

        expect(wrapper.props('modelValue')).toBeNull();
        expect(wrapper.get('[role="alert"]').text()).toContain('The file is too small');
    });

    it('rejects an empty file by default', async () => {
        const wrapper = mountField();

        await select(wrapper, [ makeFile(0) ]);

        expect(wrapper.get('[role="alert"]').exists()).toBe(true);
    });

    it('clears the too small error when a good file\'s picked', async () => {
        const wrapper = mountField({ minSize: 1000 });

        await select(wrapper, [ makeFile(10) ]);
        await select(wrapper, [ makeFile(2000) ]);

        expect(wrapper.find('[role="alert"]').exists()).toBe(false);
    });

    it('removes the file', async () => {
        const wrapper = mountField();
        await select(wrapper, [ makeFile() ]);
        const url = wrapper.props('modelValue').url;

        await wrapper.get('button').trigger('click');

        expect(wrapper.props('modelValue')).toBeNull();
        expect(URL.revokeObjectURL).toHaveBeenCalledWith(url);
        expect(wrapper.find('button').exists()).toBe(false);
    });

    it('can\'t be removed when it isn\'t removable', async () => {
        const wrapper = mountField({ removable: false });

        await select(wrapper, [ makeFile() ]);

        expect(wrapper.find('button').exists()).toBe(false);
    });

    it('frees the preview URL when unmounted', async () => {
        const wrapper = mountField();
        await select(wrapper, [ makeFile() ]);
        const url = wrapper.props('modelValue').url;

        wrapper.unmount();

        expect(URL.revokeObjectURL).toHaveBeenCalledWith(url);
    });

    describe('preview', () => {
        it('shows a new image', async () => {
            const wrapper = mountField({ preview: true });

            await select(wrapper, [ makeFile(2048, 'image/png', 'photo.png') ]);

            const img = wrapper.get('img');
            expect(img.attributes('src')).toBe(wrapper.props('modelValue').url);
            expect(img.attributes('alt')).toBe('photo.png');
            expect(wrapper.text()).not.toContain('Existing:');
        });

        it('shows a new non-image file\'s name & size', async () => {
            const wrapper = mountField({ preview: true });

            await select(wrapper, [ makeFile(2048, 'application/pdf', 'report.pdf') ]);

            expect(wrapper.find('img').exists()).toBe(false);
            expect(wrapper.text()).toContain('report.pdf');
            expect(wrapper.text()).toContain('2 KB');
        });

        it('shows an existing image', () => {
            const file = { file: faker.image.url(), originalFilename: 'photo.jpg', mimeType: 'image/jpeg' };
            const wrapper = mountField({ preview: true, modelValue: file });

            expect(wrapper.text()).toContain('Existing:');
            expect(wrapper.get('img').attributes('src')).toBe(file.file);
        });

        it('treats an existing file without a type as an image', () => {
            const wrapper = mountField({ preview: true, modelValue: { file: faker.image.url() } });

            expect(wrapper.find('img').exists()).toBe(true);
        });

        it('shows an existing non-image file\'s name', () => {
            const file = { file: faker.internet.url(), originalFilename: 'terms.pdf', mimeType: 'application/pdf' };
            const wrapper = mountField({ preview: true, modelValue: file });

            expect(wrapper.find('img').exists()).toBe(false);
            expect(wrapper.get('a').attributes('href')).toBe(file.file);
            expect(wrapper.text()).toContain('terms.pdf');
        });

        it('says when an image is missing', async () => {
            const wrapper = mountField({ preview: true, modelValue: { file: faker.image.url() } });

            await wrapper.get('img').trigger('error');

            expect(wrapper.find('img').exists()).toBe(false);
            expect(wrapper.text()).toContain('Image missing');
        });
    });

    it('links to an existing file without a preview', () => {
        const file = { file: faker.internet.url(), originalFilename: 'terms.pdf' };
        const wrapper = mountField({ modelValue: file });

        expect(wrapper.get('a').attributes('href')).toBe(file.file);
        expect(wrapper.get('a').text()).toBe('terms.pdf');
    });

    it('names an existing file without a name', () => {
        const wrapper = mountField({ modelValue: { file: faker.internet.url() } });

        expect(wrapper.get('a').text()).toBe('Existing file');
    });
});
