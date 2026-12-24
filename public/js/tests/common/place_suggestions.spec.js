import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import { faker } from '@faker-js/faker';
import PlaceSuggestions from '@/common/place_suggestions.vue';
import { placeSuggestion } from '@tests/helpers/places';

describe('PlaceSuggestions', () => {
    const listId = faker.string.alpha(10);
    const suggestions = [
        placeSuggestion('123 Main St', {}, 'Edmonton'),
        placeSuggestion('124 Main St', {}, 'Calgary'),
    ];

    const mountSuggestions = (props = {}) => mount(PlaceSuggestions, {
        props: { listId, suggestions, activeIndex: -1, ...props },
    });

    it('is empty without suggestions', () => {
        expect(mountSuggestions({ suggestions: [] }).find('ul').exists()).toBe(false);
    });

    it('lists the suggestions, with the attribution Google requires', () => {
        const wrapper = mountSuggestions();

        expect(wrapper.get('ul').attributes('id')).toBe(listId);
        expect(wrapper.findAll('[role="option"]').map((option) => option.text()))
            .toEqual([ '123 Main StEdmonton', '124 Main StCalgary' ]);
        expect(wrapper.get('img').attributes('alt')).toBe('Google Maps');
    });

    it('marks the active one, by the ID the input refers to', () => {
        const options = mountSuggestions({ activeIndex: 1 }).findAll('[role="option"]');

        expect(options.map((option) => option.attributes('aria-selected'))).toEqual([ 'false', 'true' ]);
        expect(options[1].attributes('id')).toBe(listId + '-1');
    });

    it('emits the one that\'s selected or pointed at', async () => {
        const wrapper = mountSuggestions();
        const option = wrapper.findAll('[role="option"]')[1];

        await option.trigger('mouseover');
        expect(wrapper.emitted('activate')).toEqual([ [ 1 ] ]);

        await option.trigger('mousedown');
        expect(wrapper.emitted('select')).toEqual([ [ suggestions[1] ] ]);
    });

    it('keeps the focus in the field when one\'s clicked, as leaving it closes the list', () => {
        const event = new MouseEvent('mousedown', { bubbles: true, cancelable: true });

        mountSuggestions().get('[role="option"]').element.dispatchEvent(event);

        expect(event.defaultPrevented).toBe(true);
    });
});
