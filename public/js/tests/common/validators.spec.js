import { describe, expect, it } from 'vitest';
import { validPhone } from '@/common/validators';

describe('validPhone', () => {
    it.each([
        [ 'empty', '' ],
        [ 'null', null ],
        [ 'a national number', '780-555-1234' ],
        [ 'an international number', '+44 20 7946 0958' ],
    ])('accepts %s', (label, value) => {
        expect(validPhone(value)).toBe(true);
    });

    it.each([
        [ 'too short', '555-1234' ],
        [ 'not a number', 'phone' ],
        [ 'an invalid area code', '000-555-1234' ],
    ])('rejects %s', (label, value) => {
        expect(validPhone(value)).toBe(false);
    });
});
