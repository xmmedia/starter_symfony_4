import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import { faker } from '@faker-js/faker';
import Impersonate from '@/admin/user/component/impersonate.vue';
import ImpersonationBar from '@/common/impersonation_bar.vue';

describe('impersonation', () => {
    it('starts with the user\'s email, encoded', () => {
        const wrapper = mount(Impersonate, { props: { userEmail: 'a+b@example.com' } });

        expect(wrapper.attributes('href')).toBe('/switch-user/redirect?_switch_user=a%2Bb%40example.com');
    });

    it('shows who\'s being impersonated & how to exit', () => {
        const user = { name: faker.person.fullName(), email: faker.internet.email(), userId: faker.string.uuid() };
        const wrapper = mount(ImpersonationBar, { props: user });

        expect(wrapper.text()).toContain(`Impersonating ${user.name} (${user.email})`);
        expect(wrapper.get('a').attributes('href'))
            .toBe('/switch-user/redirect?_switch_user=_exit&userId=' + user.userId);
    });
});
