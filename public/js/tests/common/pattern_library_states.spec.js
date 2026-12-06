import { afterEach, describe, expect, it } from 'vitest';
import { initPatternLibraryStates } from '@/common/pattern_library_states';

// adds a stylesheet & returns it
const addStyles = (css) => {
    const style = document.createElement('style');
    style.textContent = css;
    document.head.append(style);

    return style.sheet;
};

// each rule's selector & declarations, in order
const rules = (container) => [ ...container.cssRules ].map((rule) => `${rule.selectorText} ${rule.style.cssText}`);

describe('initPatternLibraryStates', () => {
    afterEach(() => {
        document.head.replaceChildren();
    });

    it('copies a rule with the state as an attribute, straight after it', () => {
        const sheet = addStyles('.button:hover { color: red; } .other { color: blue; }');

        initPatternLibraryStates();

        expect(rules(sheet)).toEqual([
            '.button:hover color: red;',
            '.button[data-pl-state~="hover"] color: red;',
            '.other color: blue;',
        ]);
    });

    it.each([
        [ 'focus-visible', 'a:focus-visible', 'a[data-pl-state~="focus-visible"]' ],
        [ 'focus-within', 'div:focus-within', 'div[data-pl-state~="focus-within"]' ],
        [ 'focus', 'input:focus ~ label', 'input[data-pl-state~="focus"] ~ label' ],
        [ 'active', '.button:active', '.button[data-pl-state~="active"]' ],
        [ 'every state in a selector', 'a:hover, a:focus', 'a[data-pl-state~="hover"], a[data-pl-state~="focus"]' ],
    ])('copies %s', (label, selector, expected) => {
        const sheet = addStyles(`${selector} { color: red; }`);

        initPatternLibraryStates();

        expect(sheet.cssRules[1].selectorText).toBe(expected);
    });

    it('leaves rules without a state alone', () => {
        const sheet = addStyles('.button { color: red; } a:visited { color: blue; } .hovered { color: green; }');

        initPatternLibraryStates();

        expect(sheet.cssRules).toHaveLength(3);
    });

    it('doesn\'t treat a Tailwind variant\'s class name as a state', () => {
        const sheet = addStyles('.hover\\:underline:hover { text-decoration: underline; }');

        initPatternLibraryStates();

        expect(sheet.cssRules[1].selectorText).toBe('.hover\\:underline[data-pl-state~="hover"]');
    });

    it('puts the state before a pseudo-element', () => {
        const sheet = addStyles('input::file-selector-button:hover { color: red; }');

        initPatternLibraryStates();

        expect(sheet.cssRules[1].selectorText).toBe('input[data-pl-state~="hover"]::file-selector-button');
    });

    it('takes copies out of @media (hover: hover), after the media block', () => {
        const sheet = addStyles(`
            @media (hover: hover) { .button:hover { color: red; } .button { color: blue; } }
            .after { color: green; }
        `);

        initPatternLibraryStates();

        expect(sheet.cssRules).toHaveLength(3);
        expect(sheet.cssRules[1].selectorText).toBe('.button[data-pl-state~="hover"]');
        expect(sheet.cssRules[1].style.color).toBe('red');
        expect(sheet.cssRules[2].selectorText).toBe('.after');
    });

    it('copies states inside other at-rules where they are', () => {
        const sheet = addStyles('@media (min-width: 640px) { .button:hover { color: red; } }');

        initPatternLibraryStates();

        expect(sheet.cssRules).toHaveLength(1);
        expect(rules(sheet.cssRules[0])).toEqual([
            '.button:hover color: red;',
            '.button[data-pl-state~="hover"] color: red;',
        ]);
    });

    it('processes each stylesheet once', () => {
        const sheet = addStyles('.button:hover { color: red; }');

        initPatternLibraryStates();
        initPatternLibraryStates();

        expect(sheet.cssRules).toHaveLength(2);
    });

    it('processes a stylesheet added later', () => {
        addStyles('.button:hover { color: red; }');
        initPatternLibraryStates();

        const sheet = addStyles('.link:hover { color: red; }');
        initPatternLibraryStates();

        expect(sheet.cssRules).toHaveLength(2);
    });
});
