import { createApp } from 'vue';
import { createPinia } from 'pinia';
import { createHead } from '@unhead/vue/client';
import { provideApolloClient } from '@vue/apollo-composable';
import { apolloClient } from './apollo';
import { logError } from './lib';
import { reloadOnChangedBuild } from './router_helpers';
import { initSentry } from './sentry';
import { setSessionStore } from './session';
import vFocus from './v_focus';
import Alert from './alert.vue';
import FieldError from './field_error.vue';
import FormButton from './form_button.vue';
import FormError from './form_error.vue';
import LoadingSpinner from './loading_spinner.vue';
import LocalTime from './local_time.vue';

// global in every app
const commonComponents = { LoadingSpinner, FormError, FieldError, FormButton, LocalTime, Alert };

/**
 * Starts a Vue app: finds out who's signed in, then mounts it. Called by each entry point (admin.js & user.js).
 *
 * @param {Object} options
 * @param {string} options.entrypoint The entry point's name in vite.config.mjs, which is also its script tag's
 *                                    data-entry (in the Twig template) & its key in the root store's
 *                                    entrypointIntegrityHashes.
 * @param {Object} options.App The root component.
 * @param {Object} options.router
 * @param {function} options.useRootStore
 * @param {Object} options.meQuery The query for the signed in user, as Me.
 * @param {Object} options.components The app's own global components, by name.
 */
export const startApp = async ({ entrypoint, App, router, useRootStore, meQuery, components = {} }) => {
    const app = createApp(App);
    const pinia = createPinia();
    app.use(pinia);
    initSentry(app, pinia, useRootStore);

    const rootStore = useRootStore(pinia);
    setSessionStore(rootStore);

    reloadOnChangedBuild(useRootStore, entrypoint);

    provideApolloClient(apolloClient);

    try {
        const { data: { Me } } = await apolloClient.query({ query: meQuery });
        // don't set a user if we didn't get anything
        if (Me) {
            rootStore.updateUser(Me);
        }

        const hash = document.querySelector(`script[data-entry="${entrypoint}"]`)?.integrity;
        if (hash) {
            rootStore.setIntegrityHash({ entrypoint, hash });
        }

        rootStore.ready();

        // after the user's set, as the router's guard checks them when it's added
        app.use(router)
            .use(createHead());

        app.directive('focus', vFocus);

        Object.entries({ ...commonComponents, ...components })
            .forEach(([ name, component ]) => app.component(name, component));

        app.mount('#app');
    } catch (e) {
        logError(e);
        alert('There was an error loading the page. The page is not working as expected. Please refresh the page.');
    }
};
