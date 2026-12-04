import { createApp } from 'vue';
import { createPinia } from 'pinia';
import { createHead } from '@unhead/vue/client';
import { logError } from '@/common/lib';

import router from './admin/router';
import { useRootStore } from '@/admin/stores/root';

import { apolloClient } from './common/apollo';
import { provideApolloClient } from '@vue/apollo-composable';
import { setSessionStore } from './common/session';

import vFocus from './common/v_focus';

import { initSentry } from './common/sentry';

import App from './admin/index.vue';

import LoadingSpinner from './common/loading_spinner.vue';
import FormError from './common/form_error.vue';
import FieldError from './common/field_error.vue';
import FormButton from './common/form_button.vue';
import AdminIcon from './common/admin_icon.vue';
import AdminIconCheck from './common/admin_icon_check.vue';
import AdminModal from './common/modal.vue';
import ActionMenu from './common/action_menu.vue';
import AdminDelete from './admin/admin_delete/index.vue';
import LocalTime from './common/local_time.vue';
import Alert from './common/alert.vue';

import { MeQuery } from './admin/queries/user.query.graphql';
import { reloadOnChangedBuild } from './common/router_helpers';

// CSS
import '../../css/admin.css';

const app = createApp(App);
const pinia = createPinia();
app.use(pinia);
initSentry(app, pinia, useRootStore);

const rootStore = useRootStore(pinia);
setSessionStore(rootStore);

reloadOnChangedBuild(useRootStore, 'admin');

provideApolloClient(apolloClient);

// run gql query to see if the user is logged in, set state to ready
// and then initialize
apolloClient.query({ query: MeQuery })
    .then(async ({ data: { Me } }) => {
        // don't set a user if we didn't get anything
        if (Me) {
            rootStore.updateUser(Me);
        }

        const entrypointScript = document.querySelector('script[data-entry="admin"]');
        if (entrypointScript && entrypointScript.integrity) {
            await rootStore.setIntegrityHash({
                entrypoint: 'admin',
                hash: entrypointScript.integrity,
            });
        }

        rootStore.ready();

        app.use(router)
            .use(createHead());

        app.directive('focus', vFocus);

        // global components
        app.component('LoadingSpinner', LoadingSpinner)
            .component('FormError', FormError)
            .component('FieldError', FieldError)
            .component('FormButton', FormButton)
            .component('AdminIcon', AdminIcon)
            .component('AdminIconCheck', AdminIconCheck)
            .component('AdminModal', AdminModal)
            .component('ActionMenu', ActionMenu)
            .component('AdminDelete', AdminDelete)
            .component('LocalTime', LocalTime)
            .component('Alert', Alert);

        app.mount('#app');
    })

    .catch((e) => {
        logError(e);
        alert('There was an error loading the page. The page is not working as expected. Please refresh the page.');
    });
