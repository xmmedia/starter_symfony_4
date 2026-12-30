import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { faker } from '@faker-js/faker';
import Impersonate from '@/admin/user/component/impersonate.vue';
import ImpersonationBar from '@/common/impersonation_bar.vue';

describe('impersonation', () => {
    let submitted;

    beforeEach(() => {
        submitted = null;
        vi.spyOn(HTMLFormElement.prototype, 'submit').mockImplementation(function () {
            submitted = {
                method: this.method,
                action: this.getAttribute('action'),
                inPage: this.isConnected,
                fields: Object.fromEntries(new FormData(this)),
            };
        });
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    const expectPosted = (fields) => {
        expect(submitted).toEqual({
            method: 'post',
            action: '/switch-user',
            inPage: true,
            fields: { ...fields, _csrf_token: expect.any(String) },
        });
        expect(document.cookie).toContain(`csrf-token_${submitted.fields._csrf_token}=csrf-token`);
    };

    it('starts by posting the user\'s email with the CSRF token', async () => {
        const userEmail = faker.internet.email();
        const wrapper = mount(Impersonate, { props: { userEmail } });

        await wrapper.trigger('click');

        expectPosted({ _switch_user: userEmail });
    });

    it('shows who\'s being impersonated & exits back to them', async () => {
        const user = { name: faker.person.fullName(), email: faker.internet.email(), userId: faker.string.uuid() };
        const wrapper = mount(ImpersonationBar, { props: user });

        expect(wrapper.text()).toContain(`Impersonating ${user.name} (${user.email})`);

        await wrapper.get('button').trigger('click');

        expectPosted({ _switch_user: '_exit', _target_path: `/switch-user/redirect?userId=${user.userId}` });
    });
});
