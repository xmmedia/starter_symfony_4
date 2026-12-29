import { beforeAll, describe, expect, it, vi } from 'vitest';
import { faker } from '@faker-js/faker';
import * as Sentry from '@sentry/vue';
import {
    date,
    dateTime,
    fileSize,
    formatPhone,
    getGraphQlErrorCode,
    getGraphQlErrorMessage,
    GraphQlErrorCodes,
    hasVuelidateProp,
    money,
    pluralize,
    tryAgainMessage,
    upperFirstFilter,
    vuelidateValue,
} from '@/common/lib';
import { graphQlError, userGraphQlError } from '@tests/helpers/wrapper';

vi.mock('@sentry/vue', () => ({
    captureException: vi.fn(),
}));

describe('getGraphQlErrorCode', () => {
    it('returns the first error\'s code', () => {
        const e = {
            graphQLErrors: [
                { extensions: { code: GraphQlErrorCodes.NOT_FOUND } },
                { extensions: { code: GraphQlErrorCodes.FORBIDDEN } },
            ],
        };

        expect(getGraphQlErrorCode(e)).toBe(GraphQlErrorCodes.NOT_FOUND);
    });

    it.each([
        [ 'undefined', undefined ],
        [ 'null', null ],
        [ 'no GraphQL errors', { graphQLErrors: [] } ],
        [ 'no extensions', { graphQLErrors: [ { message: 'Error' } ] } ],
        [ 'a plain error', new Error('Network error') ],
    ])('returns null for %s', (label, e) => {
        expect(getGraphQlErrorCode(e)).toBeNull();
    });
});

describe('getGraphQlErrorMessage', () => {
    const fallback = faker.lorem.words(3);

    it('returns the first error\'s text for the user', () => {
        const userPresentableMessage = faker.lorem.sentence();
        const e = {
            graphQLErrors: [
                { message: faker.lorem.sentence(), extensions: { userPresentableMessage } },
                { message: faker.lorem.sentence(), extensions: { userPresentableMessage: faker.lorem.sentence() } },
            ],
        };

        expect(getGraphQlErrorMessage(e, fallback)).toBe(userPresentableMessage);
    });

    it.each([
        [ 'undefined', undefined ],
        [ 'a network error', new Error('Failed to fetch') ],
        [ 'no GraphQL errors', { graphQLErrors: [] } ],
        [ 'an error with only a message', { graphQLErrors: [ { message: faker.lorem.sentence() } ] } ],
        [
            'an error with a code & no text for the user',
            { graphQLErrors: [ { message: faker.lorem.sentence(), extensions: { code: 'NOT_FOUND' } } ] },
        ],
    ])('returns the fallback for %s', (label, e) => {
        expect(getGraphQlErrorMessage(e, fallback)).toBe(fallback);
    });
});

describe('tryAgainMessage', () => {
    const tooManyRequests = (retryAfter) => ({
        graphQLErrors: [ { extensions: { code: GraphQlErrorCodes.TOO_MANY_REQUESTS, retryAfter } } ],
    });

    it.each([
        [ 1, 'Please try again in 1 minute.' ],
        [ 60, 'Please try again in 1 minute.' ],
        [ 61, 'Please try again in 2 minutes.' ],
        [ 720, 'Please try again in 12 minutes.' ],
    ])('says how many minutes for %s seconds', (retryAfter, expected) => {
        expect(tryAgainMessage(tooManyRequests(retryAfter))).toBe(expected);
    });

    it.each([
        [ 'undefined', undefined ],
        [ 'a network error', new Error('Failed to fetch') ],
        [ 'no retryAfter', tooManyRequests(undefined) ],
    ])('says to try again later for %s', (label, e) => {
        expect(tryAgainMessage(e)).toBe('Please try again later.');
    });
});

describe('GraphQlErrorCodes', () => {
    it('is frozen', () => {
        expect(Object.isFrozen(GraphQlErrorCodes)).toBe(true);
    });
});

describe('logError', () => {
    let logError;

    beforeAll(async () => {
        // setup.js has already loaded lib.js (through field_error.vue) with the real Sentry
        vi.resetModules();
        ({ logError } = await import('@/common/lib'));
    });

    it('logs the error & sends it to Sentry', () => {
        const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
        const e = new Error(faker.lorem.sentence());

        logError(e);

        expect(spy).toHaveBeenCalledWith(e);
        expect(Sentry.captureException).toHaveBeenCalledWith(e);
    });

    it.each([
        [ 'undefined', undefined ],
        [ 'null', null ],
    ])('ignores %s', (label, e) => {
        const spy = vi.spyOn(console, 'error').mockImplementation(() => {});

        logError(e);

        expect(spy).not.toHaveBeenCalled();
        expect(Sentry.captureException).not.toHaveBeenCalled();
    });
});

describe('logUnexpectedError', () => {
    let logUnexpectedError;

    beforeAll(async () => {
        // as for logError()
        vi.resetModules();
        ({ logUnexpectedError } = await import('@/common/lib'));
    });

    it.each([
        [ 'a network error', new Error('Failed to fetch') ],
        [ 'a GraphQL error without a code', graphQlError(faker.lorem.sentence()) ],
    ])('logs %s', (label, e) => {
        const spy = vi.spyOn(console, 'error').mockImplementation(() => {});

        logUnexpectedError(e);

        expect(spy).toHaveBeenCalledWith(e);
        expect(Sentry.captureException).toHaveBeenCalledWith(e);
    });

    it.each([
        [ 'a code', graphQlError(faker.lorem.sentence(), GraphQlErrorCodes.NOT_FOUND) ],
        [ 'a code & text for the user', userGraphQlError(faker.lorem.sentence()) ],
    ])('doesn\'t log an error with %s', (label, e) => {
        const spy = vi.spyOn(console, 'error').mockImplementation(() => {});

        logUnexpectedError(e);

        expect(spy).not.toHaveBeenCalled();
        expect(Sentry.captureException).not.toHaveBeenCalled();
    });
});

describe('fileSize', () => {
    it.each([
        [ 0, '0 KB' ],
        [ 1, '1 KB' ],
        [ 1024, '1 KB' ],
        [ 1025, '2 KB' ],
        [ 1024 * 1024 - 1, '1024 KB' ],
        [ 1024 * 1024, '1.0 MB' ],
        [ 2.5 * 1024 * 1024, '2.5 MB' ],
    ])('formats %i bytes as %s', (bytes, expected) => {
        expect(fileSize(bytes)).toBe(expected);
    });
});

describe('formatPhone', () => {
    it('formats a national number', () => {
        expect(formatPhone({ phoneNumber: '+17805551234' })).toBe('(780) 555-1234');
    });

    it('adds the extension', () => {
        expect(formatPhone({ phoneNumber: '+17805551234', extension: '12' })).toBe('(780) 555-1234 ext. 12');
    });

    it('formats in the given format', () => {
        expect(formatPhone({ phoneNumber: '+17805551234' }, 'E.164')).toBe('+17805551234');
    });

    it.each([
        [ 'null', null ],
        [ 'an empty string', '' ],
        [ 'an object without a number', { extension: '12' } ],
    ])('returns %s unchanged', (label, phone) => {
        expect(formatPhone(phone)).toBe(phone);
    });
});

describe('date', () => {
    it('formats a date string', () => {
        expect(date('2026-09-22')).toBe('Sep 22, 2026');
    });

    it('formats a Date', () => {
        expect(date(new Date(2026, 8, 22), 'Y-m-d')).toBe('2026-09-22');
    });

    it('returns null for null', () => {
        expect(date(null)).toBeNull();
    });
});

describe('dateTime', () => {
    it('formats a date time string', () => {
        expect(dateTime('2026-09-22 14:05:00')).toBe('Tuesday September 22, 2026 at 2:05PM');
    });

    it('formats a Date', () => {
        expect(dateTime(new Date(2026, 8, 22, 14, 5), 'Y-m-d H:i')).toBe('2026-09-22 14:05');
    });

    it('returns null for null', () => {
        expect(dateTime(null)).toBeNull();
    });
});

describe('money', () => {
    it('formats cents as dollars', () => {
        expect(money(123456)).toBe('$1,234.56');
    });

    it('formats with the given decimals', () => {
        expect(money(123456, 0)).toBe('$1,235');
    });
});

describe('pluralize', () => {
    it.each([
        [ 0, 'characters' ],
        [ 1, 'character' ],
        [ 2, 'characters' ],
    ])('pluralizes for %i', (count, expected) => {
        expect(pluralize('character', count)).toBe(expected);
    });
});

describe('upperFirstFilter', () => {
    it.each([
        [ 'SUPER_ADMIN', 'Super admin' ],
        [ 'userWasAdded', 'User was added' ],
        [ '', '' ],
    ])('converts %s', (value, expected) => {
        expect(upperFirstFilter(value)).toBe(expected);
    });
});

describe('vuelidate helpers', () => {
    const v = {
        required: { $invalid: false },
        minLength: { $invalid: true },
    };

    it('checks if the validator exists', () => {
        expect(hasVuelidateProp(v, 'required')).toBe(true);
        expect(hasVuelidateProp(v, 'email')).toBe(false);
        expect(hasVuelidateProp(null, 'required')).toBe(false);
    });

    it('returns whether the validator passes', () => {
        expect(vuelidateValue(v, 'required')).toBe(true);
        expect(vuelidateValue(v, 'minLength')).toBe(false);
    });

    it('treats a missing validator as passing', () => {
        expect(vuelidateValue(v, 'email')).toBe(true);
        expect(vuelidateValue(null, 'email')).toBe(true);
    });
});
