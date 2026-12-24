import { startApp } from './common/start_app';

import App from './admin/index.vue';
import router from './admin/router';
import { useRootStore } from '@/admin/stores/root';
import { MeQuery } from './admin/queries/user.query.graphql';

import AdminIcon from './common/admin_icon.vue';
import AdminIconCheck from './common/admin_icon_check.vue';
import AdminModal from './common/modal.vue';
import ActionMenu from './common/action_menu.vue';
import AdminDelete from './admin/admin_delete/index.vue';

// CSS
import '../../css/admin.css';

startApp({
    entrypoint: 'admin',
    App,
    router,
    useRootStore,
    meQuery: MeQuery,
    // global components, along with the ones in start_app.js
    components: { AdminIcon, AdminIconCheck, AdminModal, ActionMenu, AdminDelete },
});
