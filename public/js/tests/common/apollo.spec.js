import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { gql } from '@apollo/client/core';
import { faker } from '@faker-js/faker';
import { apolloClient } from '@/common/apollo';
import { csrfToken } from '@/common/csrf';
import { GraphQlErrorCodes } from '@/common/lib';
import { endMaintenance, maintenance } from '@/common/maintenance';
import { onSignedOut, resumeSession, setSessionStore } from '@/common/session';

const MeQuery = gql`query MeQuery { Me { userId } }`;
const UserQuery = gql`query UserQuery($user: UserInput) { User(user: $user) { userId } }`;
const SaveMutation = gql`mutation SaveMutation { Save }`;
const UploadMutation = gql`mutation UploadMutation($file: Upload!) { Upload(file: $file) }`;

const json = (body, status = 200) => new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
});

describe('apolloClient', () => {
    let me;

    // what was sent: the URL & the fetch options
    const sent = (call = 0) => {
        const [ url, options ] = fetch.mock.calls[call];

        return { path: new URL(url).pathname, headers: options.headers, body: options.body };
    };

    beforeEach(() => {
        me = { data: { Me: { userId: faker.string.uuid() } } };
        // a batch's response has a result for each of its operations
        vi.stubGlobal('fetch', vi.fn(async (url, { body }) => json(JSON.parse(body).map(() => me))));
    });

    afterEach(() => {
        setSessionStore(null);
        endMaintenance();
        resumeSession();
    });

    it('sends requests made together in one batch, with the CSRF token', async () => {
        const results = await Promise.all([
            apolloClient.query({ query: MeQuery }),
            apolloClient.query({ query: UserQuery }),
        ]);

        expect(fetch).toHaveBeenCalledOnce();
        expect(sent().path).toBe('/graphql/batch');
        expect(sent().headers['csrf-token']).toBe(csrfToken());
        expect(JSON.parse(sent().body).map(({ operationName }) => operationName)).toEqual([ 'MeQuery', 'UserQuery' ]);
        expect(results[0].data).toEqual(me.data);
    });

    it('doesn\'t cache', async () => {
        await apolloClient.query({ query: MeQuery });
        await apolloClient.query({ query: MeQuery });

        expect(fetch).toHaveBeenCalledTimes(2);
    });

    it('sends a file by itself as form data, with the CSRF token', async () => {
        fetch.mockImplementation(async () => json({ data: { Upload: true } }));
        const file = new File([ faker.lorem.sentence() ], 'notes.txt', { type: 'text/plain' });

        await apolloClient.mutate({ mutation: UploadMutation, variables: { file } });

        expect(sent().path).toBe('/graphql');
        expect(sent().headers['csrf-token']).toBe(csrfToken());
        expect(sent().body).toBeInstanceOf(FormData);
        expect(sent().body.get('1').name).toBe('notes.txt');
    });

    it('removes __typename from the variables, as the server\'s inputs don\'t have it', async () => {
        const user = { firstName: faker.person.firstName(), address: { city: faker.location.city() } };

        await apolloClient.query({
            query: UserQuery,
            variables: { user: { ...user, __typename: 'User', address: { ...user.address, __typename: 'Address' } } },
        });

        expect(JSON.parse(sent().body)[0].variables).toEqual({ user });
    });

    describe('errors', () => {
        let consoleError;

        beforeEach(() => {
            consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
        });

        const logged = () => consoleError.mock.calls.map(([ message ]) => message);

        it('are logged with their code & debug message', async () => {
            const message = faker.lorem.sentence();
            const debugMessage = faker.lorem.sentence();
            fetch.mockImplementation(async () => json([ {
                errors: [ { message, debugMessage, path: [ 'Me' ], extensions: { code: 'NOT_FOUND' } } ],
            } ]));

            await expect(apolloClient.query({ query: MeQuery })).rejects.toThrow(message);

            expect(logged()[0]).toContain(`Message: ${message}`);
            expect(logged()[0]).toContain('Code: NOT_FOUND');
            expect(logged()[1]).toBe(debugMessage);
        });

        it('are logged when the request fails', async () => {
            fetch.mockRejectedValue(new TypeError('Failed to fetch'));

            await expect(apolloClient.mutate({ mutation: SaveMutation })).rejects.toThrow('Failed to fetch');

            expect(logged()).toEqual([ '[Network error]: TypeError: Failed to fetch' ]);
        });

        it('aren\'t logged for maintenance: the request\'s held & sent again once it\'s over', async () => {
            const message = faker.lorem.sentence();
            const error = { message, extensions: { code: GraphQlErrorCodes.MAINTENANCE } };
            fetch.mockImplementationOnce(async () => json({ errors: [ error ] }, 503));

            const request = apolloClient.query({ query: MeQuery });
            await vi.waitFor(() => expect(maintenance.value).toEqual({ message, until: null }));
            endMaintenance();

            await expect(request).resolves.toMatchObject(me);
            expect(fetch).toHaveBeenCalledTimes(2);
            expect(logged()).toEqual([]);
        });
    });

    describe('when there\'s no response', () => {
        const noResponse = new TypeError('Failed to fetch');

        // waits for every attempt. Its rejection is caught first, so it isn't unhandled while waiting
        const settle = async (request) => {
            const [ result ] = await Promise.all([ Promise.allSettled([ request ]), vi.runAllTimersAsync() ]);

            return result[0];
        };

        beforeEach(() => {
            vi.useFakeTimers();
            vi.spyOn(console, 'error').mockImplementation(() => {});
        });

        afterEach(() => {
            vi.useRealTimers();
        });

        it('sends a query again', async () => {
            fetch.mockRejectedValueOnce(noResponse);

            const { value } = await settle(apolloClient.query({ query: MeQuery }));

            expect(value.data).toEqual(me.data);
            expect(fetch).toHaveBeenCalledTimes(2);
        });

        it('gives up after 3 attempts', async () => {
            fetch.mockRejectedValue(noResponse);

            const { reason } = await settle(apolloClient.query({ query: MeQuery }));

            expect(reason.networkError).toBe(noResponse);
            expect(fetch).toHaveBeenCalledTimes(3);
        });

        it('never sends a mutation again, as the server may have handled it', async () => {
            fetch.mockRejectedValue(noResponse);

            const { reason } = await settle(apolloClient.mutate({ mutation: SaveMutation }));

            expect(reason.networkError).toBe(noResponse);
            expect(fetch).toHaveBeenCalledOnce();
        });

        it('sets the CSRF cookie again for each attempt', async () => {
            const cookies = [];
            const csrfCookies = () => document.cookie.split('; ').filter((cookie) => cookie.includes('csrf-token_'));
            fetch.mockImplementation(async () => {
                cookies.push(csrfCookies().length);
                // cleared by another request's response, as Symfony does
                csrfCookies().forEach((cookie) => { document.cookie = cookie + '; path=/; max-age=0'; });

                throw noResponse;
            });

            await settle(apolloClient.query({ query: MeQuery }));

            expect(cookies).toEqual([ 1, 1, 1 ]);
        });
    });

    it('doesn\'t send a query again when the server answers with an error', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        fetch.mockImplementation(async () => json({}, 500));

        await expect(apolloClient.query({ query: MeQuery })).rejects.toThrow('500');

        expect(fetch).toHaveBeenCalledOnce();
    });

    it('holds a request while they\'re signed out & sends it again with the CSRF token', async () => {
        // the error's logged before it's held
        vi.spyOn(console, 'error').mockImplementation(() => {});
        setSessionStore({ loggedIn: true });
        const signedOut = vi.fn();
        const removeListener = onSignedOut(signedOut);
        fetch.mockImplementationOnce(async () => json([ {
            data: { Me: null },
            errors: [ { message: 'Access denied', extensions: { code: GraphQlErrorCodes.UNAUTHENTICATED } } ],
        } ]));

        const request = apolloClient.query({ query: MeQuery });
        await vi.waitFor(() => expect(signedOut).toHaveBeenCalledOnce());
        removeListener();
        resumeSession();

        await expect(request).resolves.toMatchObject(me);
        expect(sent(1).headers['csrf-token']).toBe(csrfToken());
    });
});
