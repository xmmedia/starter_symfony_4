import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { faker } from '@faker-js/faker';
import {
    fetchSessionInfo,
    onSignedOut,
    resumeSession,
    SessionInfoError,
    sessionLink,
    setSessionStore,
} from '@/common/session';
import { endMaintenance, maintenance, MaintenanceError } from '@/common/maintenance';
import { GraphQlErrorCodes } from '@/common/lib';
import { flush, run } from '@tests/helpers/apollo_link';

const unauthenticated = { code: GraphQlErrorCodes.UNAUTHENTICATED };

const jsonResponse = (status, body) => ({
    ok: 200 <= status && 300 > status,
    status,
    json: () => Promise.resolve(body),
});

describe('session', () => {
    let signedOut;
    let removeListener;

    beforeEach(() => {
        setSessionStore({ loggedIn: true });
        signedOut = vi.fn();
        removeListener = onSignedOut(signedOut);
    });

    afterEach(() => {
        removeListener();
        resumeSession();
        endMaintenance();
    });

    describe('sessionLink', () => {
        it('passes results through', async () => {
            const result = { data: { Me: { userId: faker.string.uuid() } } };
            const request = run(sessionLink, [ { result } ]);
            await flush();

            expect(request.next).toHaveBeenCalledWith(result);
            expect(request.complete).toHaveBeenCalled();
            expect(signedOut).not.toHaveBeenCalled();
        });

        it('passes the result through if they weren\'t signed in', async () => {
            setSessionStore({ loggedIn: false });
            const result = { data: { Me: null }, errors: [ { extensions: unauthenticated } ] };
            const request = run(sessionLink, [ { result } ]);
            await flush();

            expect(request.next).toHaveBeenCalledWith(result);
            expect(signedOut).not.toHaveBeenCalled();
        });

        it.each([
            [ 'an error', { data: null, errors: [ { extensions: unauthenticated } ] } ],
            [ 'a warning', { data: { Me: null }, extensions: { warnings: [ { extensions: unauthenticated } ] } } ],
        ])('holds a request denied with %s until they sign back in', async (label, deniedResult) => {
            const result = { data: { Me: { userId: faker.string.uuid() } } };
            const request = run(sessionLink, [ { result: deniedResult }, { result } ]);
            await flush();

            expect(request.next).not.toHaveBeenCalled();
            expect(request.complete).not.toHaveBeenCalled();
            expect(signedOut).toHaveBeenCalledOnce();

            resumeSession();
            await flush();

            expect(request.attempts()).toBe(2);
            expect(request.next).toHaveBeenCalledWith(result);
            expect(request.complete).toHaveBeenCalled();
        });

        it('passes a forbidden result through', async () => {
            const result = { data: null, errors: [ { extensions: { code: GraphQlErrorCodes.FORBIDDEN } } ] };
            const request = run(sessionLink, [ { result } ]);
            await flush();

            expect(request.next).toHaveBeenCalledWith(result);
            expect(signedOut).not.toHaveBeenCalled();
        });

        it('stops calling a removed listener', async () => {
            removeListener();
            run(sessionLink, [ { result: { data: null, errors: [ { extensions: unauthenticated } ] } } ]);
            await flush();

            expect(signedOut).not.toHaveBeenCalled();
        });
    });

    describe('fetchSessionInfo', () => {
        it('gets the session info', async () => {
            const body = { userId: faker.string.uuid(), remaining: faker.number.int(3600) };
            const fetch = vi.fn().mockResolvedValue(jsonResponse(200, body));
            vi.stubGlobal('fetch', fetch);

            await expect(fetchSessionInfo()).resolves.toEqual(body);
            expect(fetch).toHaveBeenCalledWith('/session-info', expect.objectContaining({ method: 'GET' }));
        });

        it('throws on a failed request', async () => {
            vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(500, {})));

            const error = await fetchSessionInfo('POST').catch((e) => e);

            expect(error).toBeInstanceOf(SessionInfoError);
            expect(error.status).toBe(500);
        });

        it('throws when the response isn\'t JSON', async () => {
            vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
                ok: true,
                status: 200,
                json: () => Promise.reject(new SyntaxError('Unexpected token <')),
            }));

            await expect(fetchSessionInfo()).rejects.toBeInstanceOf(SessionInfoError);
        });

        it('starts maintenance', async () => {
            const message = faker.lorem.sentence();
            const body = { errors: [ { message, extensions: { code: GraphQlErrorCodes.MAINTENANCE } } ] };
            vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(503, body)));

            await expect(fetchSessionInfo()).rejects.toBeInstanceOf(MaintenanceError);
            expect(maintenance.value.message).toBe(message);
        });
    });
});
