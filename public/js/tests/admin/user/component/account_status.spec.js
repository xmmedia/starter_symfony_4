import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import AccountStatus from '@/admin/user/component/account_status.vue';

describe('AccountStatus', () => {
    it.each([
        [ 'Active', { active: true, verified: true } ],
        [ 'Not Verified', { active: true, verified: false } ],
        [ 'Inactive', { active: false, verified: true } ],
        // being inactive is what stops them signing in, so it's shown first
        [ 'Inactive', { active: false, verified: false } ],
    ])('is %s for %o', (expected, user) => {
        expect(mount(AccountStatus, { props: { user } }).text()).toBe(expected);
    });
});
