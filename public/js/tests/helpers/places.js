import { vi } from 'vitest';
import { faker } from '@faker-js/faker';

// A fake of the Google Maps loader's Places library. A spec mocks the loader with this file:
//   vi.mock('@googlemaps/js-api-loader', async () => await import('@tests/helpers/places'));
export const fetchAutocompleteSuggestions = vi.fn();

export class AutocompleteSessionToken {}

export const setOptions = () => {};
export const importLibrary = vi.fn(async () => ({
    AutocompleteSessionToken,
    AutocompleteSuggestion: { fetchAutocompleteSuggestions: (...args) => fetchAutocompleteSuggestions(...args) },
}));

/**
 * A suggestion as Google gives it, whose place has the address components: { type: shortText }.
 */
export const placeSuggestion = (mainText, components = {}, secondaryText = faker.location.city()) => ({
    placePrediction: {
        placeId: faker.string.uuid(),
        mainText,
        secondaryText,
        toPlace: () => ({
            fetchFields: vi.fn().mockResolvedValue({}),
            addressComponents: Object.entries(components)
                .map(([ type, text ]) => ({ types: [ type ], shortText: text, longText: text })),
        }),
    },
});
