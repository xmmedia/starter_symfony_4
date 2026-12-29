import { flushPromises } from '@vue/test-utils';

// Finding things in a mounted component (or any part of it) the way a user would, by the text they see

/**
 * The form field whose label contains the text, as an element (an input, select or textarea). Throws if there's none.
 */
export const fieldByLabel = (wrapper, text) => {
    const label = wrapper.findAll('label').find((element) => element.text().includes(text));
    if (!label) {
        throw new Error(`No label containing "${text}"`);
    }

    return wrapper.find(`#${CSS.escape(label.attributes('for'))}`);
};

export const hasLabel = (wrapper, text) => wrapper.findAll('label').some((element) => element.text().includes(text));

// the button showing exactly the text, or undefined
export const buttonByText = (wrapper, text) => wrapper.findAll('button').find((button) => button.text() === text);

// the text with each run of whitespace (eg the line breaks between elements) as one space
export const normalizedText = (wrapper) => wrapper.text().replace(/\s+/g, ' ');

// submits the form, as pressing its submit button does
export const submitForm = async (wrapper) => {
    await wrapper.find('form').trigger('submit');
    await flushPromises();
};

// the dialog opened last, eg a ConfirmModal opened from another modal
export const confirmDialog = (wrapper) => wrapper.findAll('dialog').at(-1);

// the ConfirmModal's buttons, after its ×
export const confirmButtons = (wrapper) => {
    const [ , confirm, cancel ] = confirmDialog(wrapper).findAll('button');

    return { confirm, cancel };
};

/**
 * A GraphQL error as Apollo gives it, with the message & optionally an error code (extensions.code).
 */
export const graphQlError = (message, code = undefined) => ({
    graphQLErrors: [ { message, ...(code ? { extensions: { code } } : {}) } ],
});

/**
 * A GraphQL error with text for the user (extensions.userPresentableMessage), eg the bundle's UserInputError.
 */
export const userGraphQlError = (userPresentableMessage, code = 'BAD_USER_INPUT') => ({
    graphQLErrors: [ { message: 'For developers', extensions: { code, userPresentableMessage } } ],
});
