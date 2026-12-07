import { describe, expect, it, vi } from 'vitest';
import { faker } from '@faker-js/faker';
import { apolloClient } from '@/common/apollo';
import { passwordMinLength } from '@/common/validation/user';
import userValidation from '@/user/profile_edit/user.validation';
import { validate } from '@tests/helpers/validation';

vi.mock('@/common/apollo', () => ({
    apolloClient: { query: vi.fn() },
}));

describe('profile edit validation', () => {
    it.each([
        [ true, true ],
        [ false, false ],
    ])('the current password is valid when the server says %s', async (valid, expected) => {
        const password = faker.internet.password();
        apolloClient.query.mockResolvedValue({ data: { UserPasswordValid: { valid } } });

        await expect(validate(userValidation().currentPassword.valid, password)).resolves.toBe(expected);
        expect(apolloClient.query).toHaveBeenCalledWith(expect.objectContaining({
            variables: { password },
        }));
    });

    it('doesn\'t check an empty current password', async () => {
        await expect(validate(userValidation().currentPassword.valid, '')).resolves.toBe(true);
        expect(apolloClient.query).not.toHaveBeenCalled();
    });

    it('requires the current & repeated passwords', () => {
        const rules = userValidation();

        expect(validate(rules.currentPassword.required, '')).toBe(false);
        expect(validate(rules.repeatPassword.required, '')).toBe(false);
        expect(rules.currentPassword.$lazy).toBe(true);
    });

    it('uses the common password rules for the new password', () => {
        const rules = userValidation();

        expect(validate(rules.newPassword.minLength, 'a'.repeat(passwordMinLength - 1))).toBe(false);
        expect(rules.newPassword).toHaveProperty('strength');
        expect(rules.newPassword).toHaveProperty('compromised');
    });
});
