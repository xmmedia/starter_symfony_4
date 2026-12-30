import { createRouter, createWebHistory } from 'vue-router';
import { useRootStore } from './stores/root';
import {
    scrollBehaviour as scrollBehavior,
    parseQuery,
    stringifyQuery,
    logPageView,
    beforeEach,
    trackNavigation,
} from '@/common/router_helpers';
import { logUnexpectedError } from '@/common/lib';

const router = createRouter({
    history: createWebHistory(),

    routes: [
        {
            name: 'admin-dashboard',
            path: '/admin',
            component: () => import('./admin_dashboard/index.vue'),
            meta: {
                requiresAuth: true,
                role: 'ROLE_ADMIN',
            },
        },
        {
            path: '/admin/user',
            component: () => import('./user/index.vue'),
            children: [
                {
                    name: 'admin-user',
                    path: '',
                    component: () => import('./user/list.vue'),
                },
                {
                    name: 'admin-user-view',
                    path: ':userId/view',
                    component: () => import('./user/view.vue'),
                    props: true,
                },
                {
                    name: 'admin-user-add',
                    path: 'add',
                    component: () => import('./user/add.vue'),
                },
                {
                    name: 'admin-user-edit',
                    path: ':userId/edit',
                    component: () => import('./user/edit.vue'),
                    props: true,
                },
            ],
            meta: {
                requiresAuth: true,
                role: 'ROLE_ADMIN',
            },
        },
        {
            path: '/admin/auth-log',
            component: () => import('./auth_log/index.vue'),
            children: [
                {
                    name: 'admin-auth-log',
                    path: '',
                    component: () => import('./auth_log/list.vue'),
                },
                {
                    name: 'admin-auth-log-view',
                    path: ':authLogId/view',
                    component: () => import('./auth_log/view.vue'),
                    props: true,
                },
            ],
            meta: {
                requiresAuth: true,
                role: 'ROLE_ADMIN',
            },
        },

        {
            path: '/admin/messenger-queue',
            component: () => import('./messenger_queue/index.vue'),
            children: [
                {
                    name: 'admin-messenger-queue',
                    path: '',
                    component: () => import('./messenger_queue/list.vue'),
                },
                {
                    name: 'admin-messenger-queue-view',
                    path: ':id/view',
                    component: () => import('./messenger_queue/view.vue'),
                    props: true,
                },
            ],
            meta: {
                requiresAuth: true,
                role: 'ROLE_SUPER_ADMIN',
            },
        },

        {
            path: '/admin/pattern-library',
            name: 'pattern-library',
            component: () => import('./pattern_library/index.vue'),
            meta: {
                requiresAuth: true,
                role: 'ROLE_SUPER_ADMIN',
            },
        },

        {
            path: '/:pathMatch(.*)*',
            name: '404',
            component: () => import('./error/404.vue'),
        },
        {
            path: '/:pathMatch(.*)*',
            name: '403',
            component: () => import('./error/403.vue'),
        },
    ],

    scrollBehavior,
    parseQuery,
    stringifyQuery,
});

trackNavigation(router);
// a link's error (eg the page's JS file didn't load) goes no further than the router, so it's not reported otherwise
router.onError((e) => logUnexpectedError(e));
router.beforeEach(beforeEach('/login', useRootStore, 'admin'));

router.afterEach((to) => {
    logPageView(to);
});

export default router;
