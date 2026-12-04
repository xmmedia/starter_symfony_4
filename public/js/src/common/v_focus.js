export default {
    mounted (el, { value }) {
        if (value) {
            // so a modal it's in focuses it
            el.autofocus = true;
            el.focus();
        }
    },
};
