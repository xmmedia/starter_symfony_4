import { describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { createHead } from '@unhead/vue/client';
import { faker } from '@faker-js/faker';
import UserApp from '@/user/index.vue';
import ImpersonationBar from '@/common/impersonation_bar.vue';
import PublicIcon from '@/common/public_icon.vue';
import { logoutUrl } from '@/common/csrf';
import { createTestRouter } from '@tests/helpers/router';

const serverUser = (overrides = {}) => ({
    userId: faker.string.uuid(),
    email: faker.internet.email(),
    name: faker.person.fullName(),
    roles: [ 'ROLE_USER' ],
    isImpersonating: false,
    ...overrides,
});

describe('the user app', () => {
    const mountApp = async (user = null) => mount(UserApp, {
        global: {
            components: { PublicIcon },
            plugins: [
                await createTestRouter([ 'dashboard', 'login', 'user-profile-edit' ]),
                createHead(),
                createTestingPinia({ createSpy: vi.fn, initialState: { rootStore: { isReady: true, user } } }),
            ],
            stubs: { SessionExpired: true, Maintenance: true, NavigationProgress: true },
        },
    });
    // the header's links, by their text
    const links = (wrapper) => Object.fromEntries(
        wrapper.findAll('.header_nav-nav a').map((link) => [ link.text(), link.attributes('href') ]),
    );

    it('links to sign in', async () => {
        const wrapper = await mountApp();

        expect(links(wrapper)).toEqual({ 'Sign In': '/login' });
        expect(wrapper.findComponent(ImpersonationBar).exists()).toBe(false);
    });

    it('links to the user\'s profile & to sign out', async () => {
        const user = serverUser();

        expect(links(await mountApp(user))).toEqual({
            Dashboard: '/dashboard',
            [user.name]: '/user-profile-edit',
            'Sign Out': logoutUrl,
        });
    });

    it('links admins to the admin', async () => {
        const wrapper = await mountApp(serverUser({ roles: [ 'ROLE_ADMIN' ] }));

        expect(links(wrapper)).toHaveProperty('Admin', '/admin');
    });

    it('shows who\'s being impersonated', async () => {
        const user = serverUser({ isImpersonating: true });
        const wrapper = await mountApp(user);

        expect(wrapper.getComponent(ImpersonationBar).props())
            .toEqual({ name: user.name, email: user.email, userId: user.userId });
    });
});
