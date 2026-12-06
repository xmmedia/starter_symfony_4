import { ApolloLink, execute, gql, Observable } from '@apollo/client/core';
import { vi } from 'vitest';

const query = gql`query TestQuery { Me { userId } }`;

/**
 * Runs a request through the link, with a terminating link that answers each attempt
 * with the next response. A response is { result } or { error }.
 *
 * @returns {{ next: Function, error: Function, complete: Function, attempts: Function, unsubscribe: Function }}
 */
export const run = (link, responses) => {
    let attempts = 0;
    const terminating = new ApolloLink(() => new Observable((observer) => {
        const response = responses[Math.min(attempts, responses.length - 1)];
        attempts++;

        if (response.error) {
            observer.error(response.error);

            return;
        }

        observer.next(response.result);
        observer.complete();
    }));

    const observer = {
        next: vi.fn(),
        error: vi.fn(),
        complete: vi.fn(),
    };
    const subscription = execute(ApolloLink.from([ link, terminating ]), { query }).subscribe(observer);

    return {
        ...observer,
        attempts: () => attempts,
        unsubscribe: () => subscription.unsubscribe(),
    };
};

// Apollo delivers a link's results asynchronously
export const flush = () => new Promise((resolve) => setTimeout(resolve));
