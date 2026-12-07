import { describe, expect, it, vi } from 'vitest';
import { faker } from '@faker-js/faker';
import { apolloClient } from '@/common/apollo';
import userValidation from '@/admin/user/user.validation';
import { validate } from '@tests/helpers/validation';

vi.mock('@/common/apollo', () => ({
    apolloClient: { query: vi.fn() },
}));

const foundUsers = (...userIds) => ({
    data: { Users: userIds.map((userId) => ({ userId })) },
});

describe('admin user validation', () => {
    it('looks for users with the exact email', async () => {
        const email = faker.internet.email();
        apolloClient.query.mockResolvedValue(foundUsers());

        await expect(validate(userValidation().email.unique, email)).resolves.toBe(true);
        expect(apolloClient.query).toHaveBeenCalledWith(expect.objectContaining({
            variables: { filters: { emailExact: email } },
        }));
    });

    it('isn\'t unique when adding & another user has the email', async () => {
        apolloClient.query.mockResolvedValue(foundUsers(faker.string.uuid()));

        await expect(validate(userValidation().email.unique, faker.internet.email())).resolves.toBe(false);
    });

    it('is unique when editing & only the same user has the email', async () => {
        const userId = faker.string.uuid();
        apolloClient.query.mockResolvedValue(foundUsers(userId));

        await expect(validate(userValidation(userId).email.unique, faker.internet.email())).resolves.toBe(true);
    });

    it('isn\'t unique when editing & another user has the email', async () => {
        const userId = faker.string.uuid();
        apolloClient.query.mockResolvedValue(foundUsers(userId, faker.string.uuid()));

        await expect(validate(userValidation(userId).email.unique, faker.internet.email())).resolves.toBe(false);
    });

    it('allows it when the query returns nothing', async () => {
        apolloClient.query.mockResolvedValue({ data: { Users: null } });

        await expect(validate(userValidation().email.unique, faker.internet.email())).resolves.toBe(true);
    });

    it.each([
        [ 'empty', '' ],
        [ 'invalid', 'not an email' ],
    ])('doesn\'t check uniqueness when %s', async (label, value) => {
        await expect(validate(userValidation().email.unique, value)).resolves.toBe(true);
        expect(apolloClient.query).not.toHaveBeenCalled();
    });

    it('keeps the common email rules', () => {
        const rules = userValidation();

        expect(validate(rules.email.required, '')).toBe(false);
        expect(validate(rules.email.email, 'not an email')).toBe(false);
    });

    it('requires a role', () => {
        expect(validate(userValidation().role.required, '')).toBe(false);
        expect(validate(userValidation().role.required, 'ROLE_ADMIN')).toBe(true);
    });
});
