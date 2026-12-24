import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick, reactive } from 'vue';
import { mount } from '@vue/test-utils';
import FieldAddress from '@/common/field_address.vue';
import { LocalitiesQuery } from '@/common/queries/localities.query.graphql';
import { resetApollo, resolveQuery } from '@tests/helpers/apollo_composable';
import { fetchAutocompleteSuggestions, placeSuggestion } from '@tests/helpers/places';
import { fieldByLabel, hasLabel } from '@tests/helpers/wrapper';

vi.mock('@vue/apollo-composable', async () => await import('@tests/helpers/apollo_composable'));
vi.mock('@googlemaps/js-api-loader', async () => await import('@tests/helpers/places'));

const province = (name, abbreviation, country) => ({ name, abbreviation, country: { abbreviation: country } });
const localities = {
    Countries: [ { name: 'Canada', abbreviation: 'CA' }, { name: 'United States', abbreviation: 'US' } ],
    Provinces: [
        province('Alberta', 'AB', 'CA'),
        province('British Columbia', 'BC', 'CA'),
        province('Montana', 'MT', 'US'),
    ],
};
const place = {
    street_number: '123',
    route: 'Main St',
    locality: 'Edmonton',
    administrative_area_level_1: 'AB',
    country: 'CA',
    postal_code: 'T5J 0N3',
};

describe('FieldAddress', () => {
    const mountAddress = (address = {}, props = {}) => {
        resolveQuery(LocalitiesQuery, localities);
        const wrapper = mount(FieldAddress, {
            props: {
                modelValue: reactive({
                    line1: null,
                    line2: null,
                    city: null,
                    province: null,
                    postalCode: null,
                    country: null,
                    ...address,
                }),
                'onUpdate:modelValue': (modelValue) => wrapper.setProps({ modelValue: reactive(modelValue) }),
                ...props,
            },
        });

        return wrapper;
    };
    const address = (wrapper) => wrapper.props('modelValue');
    const options = (wrapper, label) => fieldByLabel(wrapper, label).findAll('option')
        .map((option) => option.text())
        .slice(1);
    // types in the field & picks the suggestion
    const pick = async (wrapper, label, value, suggestion) => {
        fetchAutocompleteSuggestions.mockResolvedValue({ suggestions: [ suggestion ] });
        await fieldByLabel(wrapper, label).setValue(value);
        await vi.advanceTimersByTimeAsync(200);
        await wrapper.get('[role="option"]').trigger('mousedown');
        await vi.advanceTimersByTimeAsync(0);
    };

    beforeEach(() => {
        vi.useFakeTimers();
        resetApollo();
        fetchAutocompleteSuggestions.mockReset().mockResolvedValue({ suggestions: [] });
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it.each([
        [ 'CA', 'Province', 'Postal code', [ 'Alberta', 'British Columbia' ] ],
        [ 'US', 'State', 'Zip code', [ 'Montana' ] ],
        [ null, 'Province/State', 'Postal/Zip code', [ 'Alberta', 'British Columbia', 'Montana' ] ],
    ])('has the labels & provinces for the country %s', (country, provinceLabel, postalCodeLabel, provinces) => {
        const wrapper = mountAddress({ country });
        const labels = wrapper.findAll('label').map((label) => label.text());

        expect(labels).toContain(provinceLabel);
        expect(labels).toContain(postalCodeLabel);
        expect(options(wrapper, provinceLabel)).toEqual(provinces);
    });

    it('clears the province when the country changes', async () => {
        const wrapper = mountAddress({ country: 'CA', province: 'AB', city: 'Edmonton' });

        await fieldByLabel(wrapper, 'Country').setValue('US');

        expect(address(wrapper)).toMatchObject({ country: 'US', province: null, city: 'Edmonton' });
        expect(options(wrapper, 'State')).toEqual([ 'Montana' ]);
    });

    it.each([
        [ 't5j 0n3', 'T5J 0N3' ],
        [ 't5j 0n3 ', 'T5J 0N3' ],
        // still typing, so the space is kept
        [ 't5j ', 'T5J ' ],
    ])('changes the postal code "%s" to "%s"', async (typed, expected) => {
        const wrapper = mountAddress({ country: 'CA' });

        await fieldByLabel(wrapper, 'Postal code').setValue(typed);

        expect(address(wrapper).postalCode).toBe(expected);
    });

    it('shows the errors from its own validation when it isn\'t given any', async () => {
        const wrapper = mountAddress();
        expect(wrapper.find('[role="alert"]').exists()).toBe(false);

        wrapper.vm.$.setupState.v$.$touch();
        await nextTick();

        // country, line 1, city, postal code & province
        expect(wrapper.findAll('[role="alert"]')).toHaveLength(5);
    });

    describe('picking a suggested address', () => {
        it('fills in the address, keeping line 2', async () => {
            const wrapper = mountAddress({ line2: 'Rear entrance' });

            await pick(wrapper, 'Line 1', '123 Main', placeSuggestion('123 Main St', place));

            expect(address(wrapper)).toEqual({
                line1: '123 Main St',
                line2: 'Rear entrance',
                city: 'Edmonton',
                province: 'AB',
                postalCode: 'T5J 0N3',
                country: 'CA',
            });
        });

        it.each([
            [ '5 123 Main', '5 123 Main St' ],
            [ '5-123 Main', '5-123 Main St' ],
            [ 'A-5-123 Main', 'A-5-123 Main St' ],
            // the unit has a dash, but isn't joined to the street number
            [ '5-10 123 Main', '5-10 123 Main St' ],
        ])('keeps the unit number they entered in "%s"', async (typed, expected) => {
            const wrapper = mountAddress();

            await pick(wrapper, 'Line 1', typed, placeSuggestion('123 Main St', place));

            expect(address(wrapper).line1).toBe(expected);
        });

        it.each([
            [
                'the street number has a dash',
                '5-37-14 Main',
                { street_number: '37-14', route: 'Main St' },
                '5-37-14 Main St',
            ],
            [ 'the place has no street', '5-123 Main', { street_number: '123' }, '5-123' ],
        ])('keeps a unit joined to the street number when %s', async (label, typed, components, expected) => {
            const wrapper = mountAddress();

            await pick(wrapper, 'Line 1', typed, placeSuggestion(expected, components));

            expect(address(wrapper).line1).toBe(expected);
        });

        it('clears what the place doesn\'t have', async () => {
            const wrapper = mountAddress({ postalCode: 'T5J 0N3' });

            await pick(wrapper, 'Line 1', 'Main St', placeSuggestion('Main St', { route: 'Main St' }));

            expect(address(wrapper)).toMatchObject({ postalCode: null, city: null });
        });

        it('keeps the country when it isn\'t shown', async () => {
            const wrapper = mountAddress({ country: 'CA' }, { showCountry: false });
            expect(hasLabel(wrapper, 'Country')).toBe(false);

            await pick(wrapper, 'Line 1', '123 Main', placeSuggestion('123 Main St', { ...place, country: 'US' }));

            expect(address(wrapper).country).toBe('CA');
        });
    });

    it('fills in only the city, province & country for a suggested city', async () => {
        const wrapper = mountAddress({ line1: '456 Other St', postalCode: 'T5J 0N3' });

        await pick(wrapper, 'City', 'London', placeSuggestion('London', {
            postal_town: 'London',
            administrative_area_level_1: 'England',
            country: 'GB',
        }));

        expect(address(wrapper)).toMatchObject({
            line1: '456 Other St',
            city: 'London',
            province: 'England',
            country: 'GB',
            postalCode: 'T5J 0N3',
        });
    });

    it('limits the suggestions to the country, following it', async () => {
        const wrapper = mountAddress({ country: 'CA' });
        const requested = async (label) => {
            await fieldByLabel(wrapper, label).setValue('Main');
            await vi.advanceTimersByTimeAsync(200);

            return fetchAutocompleteSuggestions.mock.lastCall[0].includedRegionCodes;
        };

        await expect(requested('Line 1')).resolves.toEqual([ 'CA' ]);

        await fieldByLabel(wrapper, 'Country').setValue('US');

        await expect(requested('Line 1')).resolves.toEqual([ 'US' ]);
        await expect(requested('City')).resolves.toEqual([ 'US' ]);
    });
});
