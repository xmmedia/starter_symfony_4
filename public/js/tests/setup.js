import { afterEach } from 'vitest';
import { config, enableAutoUnmount } from '@vue/test-utils';
import vFocus from '@/common/v_focus';
import FieldError from '@/common/field_error.vue';

enableAutoUnmount(afterEach);

// registered globally in common/start_app.js
config.global.directives = { focus: vFocus };
config.global.components = { FieldError };

// jsdom doesn't have it (form_button.vue uses it to show the button bar)
class IntersectionObserverStub {
    observe () {}
    unobserve () {}
    disconnect () {}
    takeRecords () {
        return [];
    }
}

globalThis.IntersectionObserver ??= IntersectionObserverStub;
