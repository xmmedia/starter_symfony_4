import { startApp } from './common/start_app';

import App from './user/index.vue';
import router from './user/router';
import { useRootStore } from '@/user/stores/root';
import { MeQuery } from './user/queries/user.query.graphql';

import PublicIcon from './common/public_icon.vue';
import UserModal from './common/modal.vue';

// CSS
import '../../css/user.css';

startApp({
    entrypoint: 'user',
    App,
    router,
    useRootStore,
    meQuery: MeQuery,
    // global components, along with the ones in start_app.js
    components: { PublicIcon, UserModal },
});
