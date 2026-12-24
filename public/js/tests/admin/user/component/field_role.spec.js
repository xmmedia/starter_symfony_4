import { describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import FieldRole from '@/admin/user/component/field_role.vue';
import { fieldByLabel } from '@tests/helpers/wrapper';

describe('FieldRole', () => {
    const mountField = (roles = [ 'ROLE_ADMIN' ], v = { $error: false, $invalid: false }) => mount(FieldRole, {
        props: { v, modelValue: 'ROLE_USER' },
        global: {
            plugins: [ createTestingPinia({
                createSpy: vi.fn,
                initialState: { rootStore: { isReady: true, user: { roles } } },
            }) ],
        },
    });
    const options = (wrapper) => wrapper.findAll('option').map((option) => option.text());

    it('lets only super admins make someone a super admin', () => {
        expect(options(mountField())).toEqual([ 'User', 'Admin' ]);
        expect(options(mountField([ 'ROLE_SUPER_ADMIN' ]))).toEqual([ 'User', 'Admin', 'Super Admin' ]);
    });

    it('updates the model', async () => {
        const wrapper = mountField();
        expect(fieldByLabel(wrapper, 'Role').element.value).toBe('ROLE_USER');

        await fieldByLabel(wrapper, 'Role').setValue('ROLE_ADMIN');

        expect(wrapper.emitted('update:modelValue')).toEqual([ [ 'ROLE_ADMIN' ] ]);
    });

    it('shows the validation error', () => {
        const wrapper = mountField(undefined, { $error: true, $invalid: true, required: { $invalid: true } });

        expect(wrapper.get('[role="alert"]').text()).toBe('A Role is required.');
    });
});
