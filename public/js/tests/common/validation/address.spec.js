import { describe, expect, it } from 'vitest';
import { faker } from '@faker-js/faker';
import addressValidation from '@/common/validation/address';
import { validate } from '@tests/helpers/validation';

describe('address validation', () => {
    const rules = addressValidation();

    it.each([ 'line1', 'city', 'province', 'postalCode', 'country' ])('requires %s', (field) => {
        expect(validate(rules[field].required, '')).toBe(false);
    });

    it('doesn\'t require line 2', () => {
        expect(rules.line2.required).toBeUndefined();
        expect(validate(rules.line2.minLength, '')).toBe(true);
    });

    it.each([
        [ 'line1', 3, 100 ],
        [ 'line2', 3, 100 ],
        [ 'city', 2, 50 ],
        [ 'postalCode', 5, 10 ],
    ])('limits %s to %i to %i characters', (field, min, max) => {
        expect(validate(rules[field].minLength, 'a'.repeat(min - 1))).toBe(false);
        expect(validate(rules[field].minLength, 'a'.repeat(min))).toBe(true);
        expect(validate(rules[field].maxLength, 'a'.repeat(max))).toBe(true);
        expect(validate(rules[field].maxLength, 'a'.repeat(max + 1))).toBe(false);
    });

    it('accepts a Canadian postal code', () => {
        expect(validate(rules.postalCode.minLength, faker.location.zipCode('?#? #?#'))).toBe(true);
    });
});
