export class UploadableFile {
    constructor (file) {
        // use for uploading
        this.file = file;
        this.id = `${file.name}-${file.size}-${file.lastModified}-${file.type}`;
        this.isImage = file.type.startsWith('image/');
        // for the preview: an image's shown, other files are opened with it
        this.url = URL.createObjectURL(file);
        this.status = null;
    }
}
