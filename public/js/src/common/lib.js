import { formatNumber as libFormatPhone } from 'libphonenumber-js';
import Flatpickr from 'flatpickr';
import pluralizeFunction from 'pluralize';
import has from 'lodash/has';
import lowerCase from 'lodash/lowerCase';
import upperFirst from 'lodash/upperFirst';
import { onBeforeUnmount, watch } from 'vue';
import { onBeforeRouteLeave } from 'vue-router';
import * as Sentry from '@sentry/vue';

export const logError = function (e) {
    if (undefined === e || null === e) {
        return;
    }

    Sentry.captureException(e);

    if (console) {
        // eslint-disable-next-line no-console
        console.error(e);
    }
};

// the codes sent in a GraphQL error's extensions.code: see the bundle's GraphQlErrorSubscriber & CodedUserError.
// MAINTENANCE is sent with a 503 by the bundle's MaintenanceSubscriber, so it arrives as a network error
// (see maintenance.js)
export const GraphQlErrorCodes = Object.freeze({
    UNAUTHENTICATED: 'UNAUTHENTICATED',
    FORBIDDEN: 'FORBIDDEN',
    NOT_FOUND: 'NOT_FOUND',
    LINK_EXPIRED: 'LINK_EXPIRED',
    TOO_MANY_REQUESTS: 'TOO_MANY_REQUESTS',
    PASSWORD_NOT_ALLOWED: 'PASSWORD_NOT_ALLOWED',
    BAD_USER_INPUT: 'BAD_USER_INPUT',
    MAINTENANCE: 'MAINTENANCE',
});

/**
 * @returns {string|null} the first GraphQL error's code, one of GraphQlErrorCodes
 */
export const getGraphQlErrorCode = function (e) {
    return e?.graphQLErrors?.[0]?.extensions?.code ?? null;
};

/**
 * When a TOO_MANY_REQUESTS error can be tried again, from its retryAfter (seconds), eg "Please try again in 4
 * minutes.", or "Please try again later." when it doesn't say.
 *
 * @returns {string}
 */
export const tryAgainMessage = function (e) {
    const retryAfter = e?.graphQLErrors?.[0]?.extensions?.retryAfter;
    if (!(retryAfter > 0)) {
        return 'Please try again later.';
    }

    const minutes = Math.ceil(retryAfter / 60);

    return `Please try again in ${minutes} ${pluralize('minute', minutes)}.`;
};

/**
 * The first GraphQL error's text for the user (extensions.userPresentableMessage), or the fallback when it doesn't have
 * any. The error's own message is for developers, so don't show it.
 *
 * @returns {string|null} null only when it's the fallback
 */
export const getGraphQlErrorMessage = function (e, fallback) {
    return e?.graphQLErrors?.[0]?.extensions?.userPresentableMessage ?? fallback;
};

/**
 * Logs the error unless it has a code, as those are thrown on purpose (eg a refusal), so they're expected. What's left
 * is a network error or a fault, eg an exception on the server.
 */
export const logUnexpectedError = function (e) {
    if (null === getGraphQlErrorCode(e)) {
        logError(e);
    }
};

export const formatPhone = function (phone, format = 'NATIONAL') {
    // empty phone number or not an object with the required key
    if (!phone || !phone.phoneNumber) {
        return phone;
    }

    let str = phone.phoneNumber;
    if (phone.extension) {
        str += ' x' + phone.extension;
    }

    return libFormatPhone(str, 'CA', format);
};

export const date = function (_date, format = 'M j, Y') {
    if (null === _date) {
        return null;
    }

    if (!(_date instanceof Date)) {
        _date = Flatpickr.parseDate(_date, 'Y-m-d');
    }

    return Flatpickr.formatDate(_date, format);
};
export const dateTime = function (_dateTime, format = 'l F j, Y \\a\\t h:iK') {
    if (null === _dateTime) {
        return null;
    }

    if (!(_dateTime instanceof Date)) {
        _dateTime = Flatpickr.parseDate(_dateTime, 'Y-m-d H:i:s');
    }

    return Flatpickr.formatDate(_dateTime, format);
};

// a file's size in bytes, as KB (rounded up) or MB
export const fileSize = (bytes) => {
    if (bytes < 1024 * 1024) {
        return `${Math.ceil(bytes / 1024)} KB`;
    }

    return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
};

export const money = function (value, decimals = 2) {
    const price = parseFloat(value / 100);

    // from what I'm reading, Android doesn't fully support the locales and options
    try {
        return price.toLocaleString('en-CA', {
            style: 'currency',
            currency: 'CAD',
            maximumFractionDigits: decimals,
        });
    } catch {
        return '$' + price.toFixed(decimals);
    }
};

export const pluralize = function (string, count) {
    return pluralizeFunction(string, count);
};

export const upperFirstFilter = function (string) {
    return upperFirst(lowerCase(string));
};

export const hasVuelidateProp = function (v, key) {
    return has(v, key);
};

export const vuelidateValue = function (v, key) {
    if (!hasVuelidateProp(v, key)) {
        return true;
    }

    return !v[key].$invalid;
};

export const addEditedWatcher = function (state, edited, variable) {
    watch(
        variable,
        () => {
            if (state.value.matches('ready')) {
                edited.value = true;
            }
        },
        { deep: true, flush: 'sync' },
    );
};

/**
 * Adds a leave confirmation dialog to the window and the Vue router when there are unsaved changes.
 *
 * @param {Ref} edited Must be Vue ref/reactivity object.
 * @param {Ref} isSaved Must be Vue ref/reactivity object.
 */
export const addLeaveConfirmation = (edited, isSaved) => {
    onBeforeRouteLeave(() => {
        const msg = 'Are you sure you want to leave? You have unsaved changes.';
        if (edited.value && !isSaved.value && !confirm(msg)) {
            return false;
        }
    });

    const unload = (e) => {
        if (edited.value && !isSaved.value) {
            e.preventDefault();
        }
    };

    window.addEventListener('beforeunload', unload);
    onBeforeUnmount(() => {
        window.removeEventListener('beforeunload', unload);
    });
};
