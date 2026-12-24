import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { faker } from '@faker-js/faker';
import { usePlaceAutocomplete } from '@/common/place_autocomplete';
import { fetchAutocompleteSuggestions, importLibrary, placeSuggestion } from '@tests/helpers/places';

vi.mock('@googlemaps/js-api-loader', async () => await import('@tests/helpers/places'));

const DEBOUNCE_MS = 200;

describe('usePlaceAutocomplete', () => {
    let onSelect;
    let autocomplete;

    const type = (value) => autocomplete.inputAttrs.value.onInput({ target: { value } });
    const search = async (value) => {
        type(value);
        await vi.advanceTimersByTimeAsync(DEBOUNCE_MS);
    };
    const press = (key) => {
        const event = { key, preventDefault: vi.fn() };
        autocomplete.inputAttrs.value.onKeydown(event);

        return event;
    };
    const lastRequest = () => fetchAutocompleteSuggestions.mock.lastCall[0];
    const results = (count = 3) => Array.from(
        { length: count },
        () => placeSuggestion(faker.location.streetAddress(), { locality: faker.location.city() }),
    );

    beforeEach(() => {
        vi.useFakeTimers();
        fetchAutocompleteSuggestions.mockReset().mockResolvedValue({ suggestions: [] });
        onSelect = vi.fn();
        autocomplete = usePlaceAutocomplete({ includedPrimaryTypes: [ 'route' ], onSelect });
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    describe('searching', () => {
        it('waits until they stop typing', async () => {
            type('123');
            await vi.advanceTimersByTimeAsync(DEBOUNCE_MS - 1);
            await search(' 123 Main ');

            expect(fetchAutocompleteSuggestions).toHaveBeenCalledOnce();
            expect(lastRequest()).toMatchObject({ input: '123 Main', includedPrimaryTypes: [ 'route' ] });
            expect(lastRequest()).not.toHaveProperty('includedRegionCodes');
        });

        it('is limited to the country', async () => {
            autocomplete.setRegionCode('CA');
            await search('123 Main');

            expect(lastRequest().includedRegionCodes).toEqual([ 'CA' ]);
        });

        it('clears the suggestions, without searching, for less than 3 characters', async () => {
            fetchAutocompleteSuggestions.mockResolvedValue({ suggestions: results() });
            await search('123 Main');
            expect(autocomplete.suggestions.value).toHaveLength(3);

            await search('12 ');

            expect(autocomplete.suggestions.value).toEqual([]);
            expect(fetchAutocompleteSuggestions).toHaveBeenCalledOnce();
        });

        it('ignores a slow response to an older search', async () => {
            let resolveOlder;
            fetchAutocompleteSuggestions.mockReturnValueOnce(new Promise((resolve) => {
                resolveOlder = resolve;
            }));
            const newer = results();

            await search('123');
            fetchAutocompleteSuggestions.mockResolvedValue({ suggestions: newer });
            await search('123 Main');
            resolveOlder({ suggestions: results() });
            await vi.advanceTimersByTimeAsync(0);

            expect(autocomplete.suggestions.value).toBe(newer);
        });

        it('logs a failure & clears the suggestions', async () => {
            const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
            fetchAutocompleteSuggestions.mockResolvedValueOnce({ suggestions: results() });
            await search('123 Main');

            fetchAutocompleteSuggestions.mockRejectedValue(new Error('No key'));
            await search('123 Main St');

            expect(autocomplete.suggestions.value).toEqual([]);
            expect(consoleError).toHaveBeenCalled();
        });
    });

    describe('a search that\'s still waiting', () => {
        let answer;

        beforeEach(async () => {
            fetchAutocompleteSuggestions.mockReturnValueOnce(new Promise((resolve, reject) => {
                answer = { resolve, reject };
            }));
            await search('123 Main');
        });

        it.each([
            [ 'they leave the field', () => autocomplete.inputAttrs.value.onBlur() ],
            [ 'they press Escape', () => press('Escape') ],
            [ 'they clear the field', () => type('') ],
        ])('doesn\'t show its suggestions once %s', async (label, leave) => {
            leave();
            answer.resolve({ suggestions: results() });
            await vi.advanceTimersByTimeAsync(0);

            expect(autocomplete.suggestions.value).toEqual([]);
        });

        it('keeps a newer search\'s suggestions when it fails', async () => {
            const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
            const newer = results();
            fetchAutocompleteSuggestions.mockResolvedValue({ suggestions: newer });
            await search('123 Main St');

            answer.reject(new Error('Timed out'));
            await vi.advanceTimersByTimeAsync(0);

            expect(autocomplete.suggestions.value).toBe(newer);
            expect(consoleError).toHaveBeenCalled();
        });
    });

    it('tries to load Google\'s library again after it failed', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        importLibrary.mockRejectedValueOnce(new Error('Could not load'));
        fetchAutocompleteSuggestions.mockResolvedValue({ suggestions: results() });

        await search('123 Main');
        expect(autocomplete.suggestions.value).toEqual([]);

        await search('123 Main St');
        expect(autocomplete.suggestions.value).toHaveLength(3);
    });

    describe('selecting', () => {
        it('gives the place\'s address components & closes the suggestions', async () => {
            const suggestions = results();
            fetchAutocompleteSuggestions.mockResolvedValue({ suggestions });
            await search('123 Main');

            await autocomplete.select(suggestions[1]);

            const [ city ] = onSelect.mock.lastCall[0];
            expect(city).toMatchObject({ types: [ 'locality' ] });
            expect(autocomplete.suggestions.value).toEqual([]);
        });

        it('ends the billing session, which is shared by the searches before it', async () => {
            await search('123');
            const { sessionToken } = lastRequest();
            await search('123 Main');
            expect(lastRequest().sessionToken).toBe(sessionToken);

            await autocomplete.select(placeSuggestion('123 Main St'));
            await search('456 Main');

            expect(lastRequest().sessionToken).not.toBe(sessionToken);
        });

        it('logs a failure without selecting anything', async () => {
            const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
            const suggestion = placeSuggestion('123 Main St');
            suggestion.placePrediction.toPlace = () => ({
                fetchFields: vi.fn().mockRejectedValue(new Error('Offline')),
            });

            await autocomplete.select(suggestion);

            expect(onSelect).not.toHaveBeenCalled();
            expect(consoleError).toHaveBeenCalled();
        });
    });

    describe('the keyboard', () => {
        let suggestions;

        beforeEach(async () => {
            suggestions = results();
            fetchAutocompleteSuggestions.mockResolvedValue({ suggestions });
            await search('123 Main');
        });

        it('moves through the suggestions', () => {
            expect(autocomplete.inputAttrs.value).toMatchObject({
                'aria-expanded': true,
                'aria-controls': autocomplete.listId,
                'aria-activedescendant': null,
            });

            expect(press('ArrowDown').preventDefault).toHaveBeenCalled();
            expect(autocomplete.activeIndex.value).toBe(0);
            expect(autocomplete.inputAttrs.value['aria-activedescendant']).toBe(autocomplete.listId + '-0');

            press('ArrowUp');
            expect(autocomplete.activeIndex.value).toBe(2);

            press('ArrowDown');
            expect(autocomplete.activeIndex.value).toBe(0);
        });

        it('selects the active suggestion on Enter', async () => {
            press('ArrowDown');
            press('Enter');
            await vi.advanceTimersByTimeAsync(0);

            expect(onSelect).toHaveBeenCalledOnce();
        });

        it('doesn\'t submit the form or select anything on Enter without an active suggestion', async () => {
            expect(press('Enter').preventDefault).toHaveBeenCalled();
            await vi.advanceTimersByTimeAsync(0);

            expect(onSelect).not.toHaveBeenCalled();
        });

        it.each([ 'Escape', 'Tab' ])('closes the suggestions on %s', (key) => {
            expect(press(key).preventDefault).not.toHaveBeenCalled();

            expect(autocomplete.suggestions.value).toEqual([]);
            expect(autocomplete.inputAttrs.value['aria-expanded']).toBe(false);
        });
    });

    it('doesn\'t search once they leave the field', async () => {
        type('123 Main');
        autocomplete.inputAttrs.value.onBlur();
        await vi.advanceTimersByTimeAsync(DEBOUNCE_MS);

        expect(fetchAutocompleteSuggestions).not.toHaveBeenCalled();
    });
});
