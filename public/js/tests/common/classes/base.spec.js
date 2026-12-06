import { describe, expect, it } from 'vitest';
import { faker } from '@faker-js/faker';
import BaseClass from '@/common/classes/base';

class Thing extends BaseClass {
    constructor (data) {
        super();
        this.data = data;
        this.name = 'own name';
        this.addGetters([ 'name', 'colour' ], 'data');
    }
}

describe('BaseClass', () => {
    it('adds getters for the data\'s keys', () => {
        const colour = faker.color.human();
        const thing = new Thing({ colour });

        expect(thing.colour).toBe(colour);

        thing.data.colour = faker.color.human();

        expect(thing.colour).toBe(thing.data.colour);
    });

    it('doesn\'t replace a property it already has', () => {
        const thing = new Thing({ name: faker.person.firstName() });

        expect(thing.name).toBe('own name');
    });

    it('checks for keys, treating undefined as missing', () => {
        const base = new BaseClass();
        const object = { a: 1, b: null, c: undefined };

        expect(base.hasKeys([ 'a', 'b' ], object)).toBe(true);
        expect(base.hasKeys([ 'a', 'c' ], object)).toBe(false);
        expect(base.hasKeys([ 'd' ], object)).toBe(false);
    });

    it('throws listing the missing keys', () => {
        const base = new BaseClass();

        expect(() => base.throwIfMissingKeys([ 'a', 'b', 'c' ], { a: 1, c: undefined }))
            .toThrow(ReferenceError);
        expect(() => base.throwIfMissingKeys([ 'a', 'b', 'c' ], { a: 1, c: undefined }))
            .toThrow('Missing key(s): b, c\nRequired key(s): a, b, c\nIncluded in class: a');
    });

    it('doesn\'t throw when every key is there', () => {
        expect(() => new BaseClass().throwIfMissingKeys([ 'a' ], { a: 0 })).not.toThrow();
    });
});
