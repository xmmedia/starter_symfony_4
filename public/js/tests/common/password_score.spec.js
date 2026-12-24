import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import { faker } from '@faker-js/faker';
import PasswordScore from '@/common/password_score.vue';

describe('PasswordScore', () => {
    const mountScore = (password, userData = []) => mount(PasswordScore, { props: { password, userData } });
    const bar = (wrapper) => wrapper.get('.h-6').classes();
    // too random to be guessed
    const strongPassword = () => faker.string.alphanumeric(24);

    it('is empty without a password', () => {
        expect(bar(mountScore(undefined))).toContain('w-0');
    });

    it('is full for a strong password', () => {
        const wrapper = mountScore(strongPassword());

        expect(bar(wrapper)).toContain('w-full');
        expect(wrapper.text()).toBe('Strength');
    });

    it('is low, saying why, for a common password', () => {
        const wrapper = mountScore('passwordpassword');

        expect(bar(wrapper)).toContain('w-1/4');
        expect(wrapper.text()).toMatch(/^Strength: .+/);
    });

    it('is low for a password that\'s too short, however strong', () => {
        expect(bar(mountScore('x9$Kq2'))).toContain('w-1/4');
    });

    it('is low for a password that\'s the user\'s own data', () => {
        // lowercase, as capitals raise the score even when it's the user's data
        const password = faker.string.alpha({ length: 24, casing: 'lower' });
        expect(bar(mountScore(password))).toContain('w-full');

        expect(bar(mountScore(password, [ password, null ]))).toContain('w-1/4');
    });

    it('follows the password', async () => {
        const wrapper = mountScore('passwordpassword');

        await wrapper.setProps({ password: strongPassword() });

        expect(bar(wrapper)).toContain('w-full');
    });
});
