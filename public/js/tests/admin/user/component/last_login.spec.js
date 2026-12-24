import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import { faker } from '@faker-js/faker';
import LastLogin from '@/admin/user/component/last_login.vue';
import LocalTime from '@/common/local_time.vue';

const mountLastLogin = (user) => mount(LastLogin, {
    props: { user },
    // registered globally in common/start_app.js
    global: { components: { LocalTime } },
});

describe('LastLogin', () => {
    it('shows when they\'ve never logged in', () => {
        const wrapper = mountLastLogin({ loginCount: 0, lastLogin: null });

        expect(wrapper.text()).toBe('Never logged in');
        expect(wrapper.find('time').exists()).toBe(false);
    });

    it('shows the last login & the count', () => {
        const lastLogin = faker.date.recent().toISOString();
        const loginCount = faker.number.int({ min: 2, max: 999 });
        const wrapper = mountLastLogin({ loginCount, lastLogin });

        expect(wrapper.get('time').attributes('datetime')).toBe(lastLogin);
        expect(wrapper.get('.badge').text()).toMatch(new RegExp(`^${loginCount}\\s+logins$`));
        expect(wrapper.get('.badge').attributes('title')).toBe(`Logged in ${loginCount} times`);
    });

    it('says login for one', () => {
        const wrapper = mountLastLogin({ loginCount: 1, lastLogin: faker.date.recent().toISOString() });

        expect(wrapper.get('.sr-only').text()).toBe('login');
        expect(wrapper.get('.badge').attributes('title')).toBe('Logged in 1 time');
    });

    it('formats a large count', () => {
        const wrapper = mountLastLogin({ loginCount: 1234, lastLogin: faker.date.recent().toISOString() });

        expect(wrapper.get('.badge').attributes('title')).toBe(`Logged in ${(1234).toLocaleString()} times`);
    });

    it('shows the count without a last login', () => {
        const wrapper = mountLastLogin({ loginCount: 3, lastLogin: null });

        expect(wrapper.find('time').exists()).toBe(false);
        expect(wrapper.get('.badge').text()).toMatch(/^3\s+logins$/);
    });
});
