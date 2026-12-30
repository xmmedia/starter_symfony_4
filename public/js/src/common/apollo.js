import { ApolloClient, InMemoryCache, ApolloLink, split } from '@apollo/client/core';
import { BatchHttpLink } from '@apollo/client/link/batch-http';
import createUploadLink from 'apollo-upload-client/createUploadLink.mjs';
import extractFiles from 'extract-files/extractFiles.mjs';
import isExtractableFile from 'extract-files/isExtractableFile.mjs';
import { onError } from '@apollo/client/link/error';
import { removeTypenameFromVariables } from '@apollo/client/link/remove-typename';
import { RetryLink } from '@apollo/client/link/retry';
import { setContext } from '@apollo/client/link/context';
import { getMainDefinition } from '@apollo/client/utilities';
import { csrfToken } from '@/common/csrf';
import { isMaintenanceError, maintenanceLink } from '@/common/maintenance';
import { sessionLink } from '@/common/session';

// sends a query again when it gets no response, such as when a phone's connection is stale after waking up.
// fetch() rejects with a TypeError for that, while an HTTP error is Apollo's ServerError, which isn't sent again.
// Never a mutation, as the server may have handled it. Must be before csrfLink: Symfony clears the CSRF cookie after
// each request, so each attempt has to set it again
const retryLink = new RetryLink({
    attempts: {
        max: 3,
        retryIf: (error, { query }) => error instanceof TypeError && 'query' === getMainDefinition(query).operation,
    },
    // waits 500ms, then 1s
    delay: { initial: 500, jitter: false },
});

// double submits the CSRF token in a header: see CsrfValidationListener
const csrfLink = setContext((_, { headers }) => {
    return {
        headers: {
            ...headers,
            'csrf-token': csrfToken(),
        },
    };
});

// docs: https://www.apollographql.com/docs/react/features/error-handling/
const errorLink = onError(({ graphQLErrors, networkError }) => {
    // maintenance isn't an error: maintenanceLink holds the request until it's over.
    // Apollo also copies the response's errors into graphQLErrors, so check first
    if (isMaintenanceError(networkError)) {
        return;
    }

    if (graphQLErrors) {
        graphQLErrors.map((error) => {
            // eslint-disable-next-line no-console
            console.error(
                `[GraphQL error]: Message: ${error.message}
                  Location: ${JSON.stringify(error.locations)}
                  Path: ${error.path}
                  Code: ${error.extensions?.code}`,
            );
            if (error.debugMessage) {
                // eslint-disable-next-line no-console
                console.error(error.debugMessage);
            }
        });
    }

    if (networkError) {
        // eslint-disable-next-line no-console
        console.error(`[Network error]: ${networkError}`);
    }
});

const link = split(
    // split based if there's an upload
    (operation) => extractFiles(operation, isExtractableFile).files.size > 0,
    createUploadLink({
        uri: window.location.origin + '/graphql',
    }),
    new BatchHttpLink({
        uri: window.location.origin + '/graphql/batch',
    }),
);

// Create the apollo client
export const apolloClient = new ApolloClient({
    // strips __typename from variables (must be before the split so both branches get it)
    link: ApolloLink.from([
        removeTypenameFromVariables(),
        maintenanceLink,
        sessionLink,
        retryLink,
        csrfLink,
        errorLink,
        link,
    ]),
    // Cache implementation
    cache: new InMemoryCache(),
    defaultOptions: {
        query: {
            // options: https://www.apollographql.com/docs/react/data/queries/#supported-fetch-policies
            // docs: https://www.apollographql.com/docs/react/api/core/ApolloClient/#ApolloClient.watchQuery
            fetchPolicy: 'no-cache',
        },
        watchQuery: {
            fetchPolicy: 'no-cache',
        },
    },
    // if you want to hide the message about installing apollo dev tools
    // only applicable to dev
    devtools: {
        enabled: false,
    },
});
