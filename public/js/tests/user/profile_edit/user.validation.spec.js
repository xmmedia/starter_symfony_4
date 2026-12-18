import { describe, expect, it, vi } from 'vitest';
import { faker } from '@faker-js/faker';
import { apolloClient } from '@/common/apollo';
import { passwordMinLength } from '@/common/validation/user';
import userValidation, { useCurrentPasswordCheck } from '@/user/profile_edit/user.validation';
import { validate } from '@tests/helpers/validation';
import { graphQlError } from '@tests/helpers/wrapper';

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
        const currentPasswordCheck = useCurrentPasswordCheck();

        await expect(currentPasswordCheck.check(password)).resolves.toBe(expected);
        expect(apolloClient.query).toHaveBeenCalledWith(expect.objectContaining({
            variables: { password },
            fetchPolicy: 'no-cache',
        }));
        expect(currentPasswordCheck.valid(password)).toBe(expected);
    });

    it('only marks the password the server just said is wrong, until it\'s reset', async () => {
        apolloClient.query.mockResolvedValue({ data: { UserPasswordValid: { valid: false } } });
        const currentPasswordCheck = useCurrentPasswordCheck();
        const password = faker.internet.password();

        await currentPasswordCheck.check(password);

        expect(currentPasswordCheck.valid(password)).toBe(false);
        expect(currentPasswordCheck.valid(`${password}a`)).toBe(true);

        currentPasswordCheck.reset();

        expect(currentPasswordCheck.valid(password)).toBe(true);
    });

    it('leaves too many wrong passwords to the form\'s submit, which says when to try again', async () => {
        apolloClient.query.mockRejectedValue(graphQlError('Too many incorrect passwords', 'TOO_MANY_REQUESTS'));

        await expect(useCurrentPasswordCheck().check(faker.internet.password())).resolves.toBe(true);
    });

    it('passes on any other error', async () => {
        const error = new Error('Network down');
        apolloClient.query.mockRejectedValue(error);

        await expect(useCurrentPasswordCheck().check(faker.internet.password())).rejects.toBe(error);
    });

    it('doesn\'t check the current password as it\'s typed', () => {
        expect(Object.keys(userValidation().currentPassword)).toEqual([ 'required' ]);
    });

    it('requires the current & repeated passwords', () => {
        const rules = userValidation();

        expect(validate(rules.currentPassword.required, '')).toBe(false);
        expect(validate(rules.repeatPassword.required, '')).toBe(false);
    });

    it('uses the common password rules for the new password', () => {
        const rules = userValidation();

        expect(validate(rules.newPassword.minLength, 'a'.repeat(passwordMinLength - 1))).toBe(false);
        expect(rules.newPassword).toHaveProperty('strength');
        expect(rules.newPassword).toHaveProperty('compromised');
    });
});
