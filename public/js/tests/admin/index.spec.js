import { describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { createHead } from '@unhead/vue/client';
import { faker } from '@faker-js/faker';
import AdminApp from '@/admin/index.vue';
import MenuSmall from '@/admin/menu/small.vue';
import MenuSubnav from '@/admin/menu/subnav.vue';
import ImpersonationBar from '@/common/impersonation_bar.vue';
import Maintenance from '@/common/maintenance.vue';
import SessionExpired from '@/common/session_expired.vue';
import { logoutUrl } from '@/common/csrf';
import { adminGlobals } from '@tests/helpers/components_dom';
import { createTestRouter } from '@tests/helpers/router';

const serverUser = (overrides = {}) => ({
    userId: faker.string.uuid(),
    email: faker.internet.email(),
    name: faker.person.fullName(),
    roles: [ 'ROLE_ADMIN' ],
    isImpersonating: false,
    ...overrides,
});

describe('the admin app', () => {
    const mountApp = async (user = null, isReady = true) => {
        const router = await createTestRouter([
            'admin-dashboard',
            'login',
            'admin-user',
            'admin-auth-log',
            'admin-messenger-queue',
            'pattern-library',
        ]);

        return mount(AdminApp, {
            global: {
                components: adminGlobals.components,
                plugins: [
                    router,
                    createHead(),
                    createTestingPinia({ createSpy: vi.fn, initialState: { rootStore: { isReady, user } } }),
                ],
                stubs: { SessionExpired: true, Maintenance: true, NavigationProgress: true },
            },
        });
    };
    const menuItems = (wrapper) => Object.values(wrapper.getComponent(MenuSubnav).props('items'));

    it('shows only that it\'s loading, & maintenance, until it\'s ready', async () => {
        const wrapper = await mountApp(null, false);

        expect(wrapper.text()).toContain('Loading…');
        expect(wrapper.find('nav').exists()).toBe(false);
        expect(wrapper.findComponent(SessionExpired).exists()).toBe(false);
        expect(wrapper.findComponent(Maintenance).exists()).toBe(true);
    });

    it('shows the menu, profile & sign out links to an admin', async () => {
        const user = serverUser();
        const wrapper = await mountApp(user);

        expect(menuItems(wrapper)).toEqual([ 'admin-user', 'admin-auth-log', 'admin-messenger-queue' ]);
        expect(wrapper.get('a[href="/profile/edit"]').text()).toBe(user.name);
        expect(wrapper.find(`a[href="${logoutUrl}"]`).exists()).toBe(true);
        expect(wrapper.findComponent(MenuSmall).exists()).toBe(true);
        expect(wrapper.findComponent(SessionExpired).exists()).toBe(true);
        expect(wrapper.findComponent(ImpersonationBar).exists()).toBe(false);
    });

    it('links to the profile without a name', async () => {
        const wrapper = await mountApp(serverUser({ name: null }));

        expect(wrapper.get('a[href="/profile/edit"]').text()).toBe('Profile');
    });

    it('shows the pattern library to a super admin (in dev)', async () => {
        const wrapper = await mountApp(serverUser({ roles: [ 'ROLE_ADMIN', 'ROLE_SUPER_ADMIN' ] }));

        expect(menuItems(wrapper)).toContain('pattern-library');
    });

    it('shows no menu when they aren\'t signed in', async () => {
        const wrapper = await mountApp();

        expect(wrapper.findComponent(MenuSubnav).exists()).toBe(false);
        expect(wrapper.findComponent(MenuSmall).exists()).toBe(false);
        expect(wrapper.find(`a[href="${logoutUrl}"]`).exists()).toBe(false);
        expect(wrapper.get('nav a').attributes('href')).toBe('/login');
    });

    it('shows who\'s being impersonated', async () => {
        const user = serverUser({ isImpersonating: true });
        const wrapper = await mountApp(user);

        expect(wrapper.getComponent(ImpersonationBar).props())
            .toEqual({ name: user.name, email: user.email, userId: user.userId });
    });
});
