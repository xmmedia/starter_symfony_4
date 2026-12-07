import { beforeEach, describe, expect, it, vi } from 'vitest';
import { faker } from '@faker-js/faker';
import { pwnedPassword } from 'hibp';
import { apolloClient } from '@/common/apollo';
import userValidation, { passwordMinLength, useRejectedPasswords } from '@/common/validation/user';
import { validate } from '@tests/helpers/validation';

vi.mock('@/common/apollo', () => ({
    apolloClient: { query: vi.fn() },
}));
vi.mock('hibp', () => ({
    pwnedPassword: vi.fn(),
}));

// random enough that zxcvbn scores it 4
const strongPassword = () => faker.internet.password({ length: 20 });

describe('user validation', () => {
    let rules;

    beforeEach(() => {
        rules = userValidation();
    });

    describe('email', () => {
        it('is required & must be an email', () => {
            expect(validate(rules.email.required, '')).toBe(false);
            expect(validate(rules.email.email, 'not an email')).toBe(false);
            expect(validate(rules.email.email, faker.internet.email())).toBe(true);
        });

        it.each([
            [ true, true ],
            [ false, false ],
        ])('is unique when the server says %s', async (unique, expected) => {
            const email = faker.internet.email();
            apolloClient.query.mockResolvedValue({ data: { UserEmailUnique: { unique } } });

            await expect(validate(rules.email.unique, email)).resolves.toBe(expected);
            expect(apolloClient.query).toHaveBeenCalledWith(expect.objectContaining({
                variables: { email },
            }));
        });

        it.each([
            [ 'empty', '' ],
            [ 'invalid', 'not an email' ],
        ])('doesn\'t check uniqueness when %s', async (label, value) => {
            await expect(validate(rules.email.unique, value)).resolves.toBe(true);
            expect(apolloClient.query).not.toHaveBeenCalled();
        });

        it('is lazy', () => {
            expect(rules.email.$lazy).toBe(true);
        });
    });

    describe('password', () => {
        it('must be long enough', () => {
            expect(validate(rules.password.minLength, 'a'.repeat(passwordMinLength - 1))).toBe(false);
            expect(validate(rules.password.minLength, 'a'.repeat(passwordMinLength))).toBe(true);
        });

        it('can\'t be too long', () => {
            expect(validate(rules.password.maxLength, 'a'.repeat(1001))).toBe(false);
        });

        describe('strength', () => {
            it('accepts a strong password', () => {
                expect(validate(rules.password.strength, strongPassword())).toBe(true);
            });

            it('rejects a weak password', () => {
                expect(validate(rules.password.strength, 'password1234')).toBe(false);
            });

            it('rejects a password made of the user\'s details', () => {
                const user = { firstName: 'Bartholomew', lastName: 'Fitzgerald' };

                expect(validate(rules.password.strength, 'BartholomewFitzgerald', user)).toBe(false);
            });

            it.each([
                [ 'null', null ],
                [ 'too short', 'a' ],
            ])('leaves %s to the other rules', (label, value) => {
                expect(validate(rules.password.strength, value)).toBe(true);
            });
        });

        describe('compromised', () => {
            it.each([
                [ 0, true ],
                [ 2, true ],
                [ 3, false ],
            ])('when in %i breaches is %s', async (breaches, expected) => {
                const password = strongPassword();
                pwnedPassword.mockResolvedValue(breaches);

                await expect(validate(rules.password.compromised, password)).resolves.toBe(expected);
                expect(pwnedPassword).toHaveBeenCalledWith(password);
            });

            it('allows it when haveibeenpwned can\'t be reached', async () => {
                pwnedPassword.mockRejectedValue(new Error('Network error'));

                await expect(validate(rules.password.compromised, strongPassword())).resolves.toBe(true);
            });

            it('doesn\'t check a short password', async () => {
                await expect(validate(rules.password.compromised, 'a')).resolves.toBe(true);
                expect(pwnedPassword).not.toHaveBeenCalled();
            });
        });
    });

    it.each([ 'firstName', 'lastName' ])('requires %s of 2 to 100 characters', (field) => {
        expect(validate(rules[field].required, '')).toBe(false);
        expect(validate(rules[field].minLength, 'a')).toBe(false);
        expect(validate(rules[field].minLength, faker.person.firstName())).toBe(true);
        expect(validate(rules[field].maxLength, 'a'.repeat(101))).toBe(false);
    });

    it('allows an empty phone number but not an invalid one', () => {
        expect(validate(rules.phoneNumber.valid, '')).toBe(true);
        expect(validate(rules.phoneNumber.valid, '555-1234')).toBe(false);
    });
});

describe('useRejectedPasswords', () => {
    it('allows a password until the server rejects it', () => {
        const { allowed, reject } = useRejectedPasswords();
        const password = strongPassword();

        expect(allowed(password)).toBe(true);

        reject(password);

        expect(allowed(password)).toBe(false);
        expect(allowed(strongPassword())).toBe(true);
    });

    it('keeps each form\'s rejected passwords separate', () => {
        const first = useRejectedPasswords();
        const second = useRejectedPasswords();
        const password = strongPassword();

        first.reject(password);

        expect(second.allowed(password)).toBe(true);
    });
});
