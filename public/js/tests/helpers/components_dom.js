import AdminIcon from '@/common/admin_icon.vue';
import AdminIconCheck from '@/common/admin_icon_check.vue';
import AdminModal from '@/common/modal.vue';
import LoadingSpinner from '@/common/loading_spinner.vue';

// registered globally in admin.js & common/start_app.js
export const adminGlobals = {
    components: { AdminIcon, AdminIconCheck, AdminModal, LoadingSpinner },
};

const stubs = {
    HTMLDialogElement: {
        showModal () {
            this.setAttribute('open', '');
        },
        close () {
            if (!this.hasAttribute('open')) {
                return;
            }
            this.removeAttribute('open');
            this.dispatchEvent(new Event('close'));
        },
    },
    HTMLElement: {
        checkVisibility () {
            return this.isConnected;
        },
        showPopover () {
            this.setAttribute('data-popover-open', '');
            const event = new Event('toggle');
            event.newState = 'open';
            this.dispatchEvent(event);
        },
        hidePopover () {
            this.removeAttribute('data-popover-open');
            const event = new Event('toggle');
            event.newState = 'closed';
            this.dispatchEvent(event);
        },
    },
};

const originals = [];

/**
 * jsdom has no <dialog> methods, checkVisibility() or popovers. Adds minimal versions to the prototypes;
 * call in beforeAll, & restoreDomStubs() in afterAll.
 */
export const stubDom = () => {
    Object.entries(stubs).forEach(([ className, methods ]) => {
        const prototype = globalThis[className].prototype;
        Object.entries(methods).forEach(([ name, method ]) => {
            originals.push([ prototype, name, Object.getOwnPropertyDescriptor(prototype, name) ]);
            Object.defineProperty(prototype, name, { value: method, configurable: true, writable: true });
        });
    });
};

export const restoreDomStubs = () => {
    // newest first, so stubbing twice still ends with the real originals
    originals.splice(0).reverse().forEach(([ prototype, name, descriptor ]) => {
        if (descriptor) {
            Object.defineProperty(prototype, name, descriptor);
        } else {
            delete prototype[name];
        }
    });
};
