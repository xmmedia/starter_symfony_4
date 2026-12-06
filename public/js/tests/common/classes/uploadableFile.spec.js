import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { faker } from '@faker-js/faker';
import { UploadableFile } from '@/common/classes/uploadableFile';

const makeFile = (type) => new File([ faker.lorem.paragraph() ], faker.system.fileName(), {
    type,
    lastModified: faker.date.past().getTime(),
});

describe('UploadableFile', () => {
    const objectUrl = 'blob:' + faker.internet.url();

    // jsdom doesn't have object URLs
    beforeEach(() => {
        URL.createObjectURL = vi.fn().mockReturnValue(objectUrl);
    });

    afterEach(() => {
        delete URL.createObjectURL;
    });

    it('identifies the file by its name, size, date & type', () => {
        const file = makeFile('application/pdf');

        expect(new UploadableFile(file).id).toBe(`${file.name}-${file.size}-${file.lastModified}-${file.type}`);
    });

    it.each([
        [ 'image/png', true ],
        [ 'image/svg+xml', true ],
        [ 'application/pdf', false ],
        // contains "image", but isn't one
        [ 'application/x-image-list', false ],
        [ '', false ],
    ])('is an image when its type is %s: %s', (type, expected) => {
        expect(new UploadableFile(makeFile(type)).isImage).toBe(expected);
    });

    it('has a URL for every file, not only images', () => {
        const file = makeFile('application/pdf');
        const uploadable = new UploadableFile(file);

        expect(uploadable.url).toBe(objectUrl);
        expect(URL.createObjectURL).toHaveBeenCalledWith(file);
        expect(uploadable.file).toBe(file);
        expect(uploadable.status).toBeNull();
    });
});
