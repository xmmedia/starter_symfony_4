import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { faker } from '@faker-js/faker';
import { createActor, fromPromise } from 'xstate';
import { logError } from '@/common/lib';
import { MaintenanceError } from '@/common/maintenance';
import { SessionInfoError } from '@/common/session';
import { sessionMachine } from '@/common/session_machine';

vi.mock('@/common/lib', async (importOriginal) => ({ ...await importOriginal(), logError: vi.fn() }));

describe('sessionMachine', () => {
    let requests;
    let resume;
    let reload;
    let actor;
    let userId;

    // each request waits until the test answers it
    const request = (method) => fromPromise(() => new Promise((resolve, reject) => {
        requests.push({ method, resolve, reject });
    }));

    const answer = async (index, result) => {
        const [ { resolve, reject } ] = requests.splice(index, 1);
        if (result instanceof Error) {
            reject(result);
        } else {
            resolve(result);
        }
        await vi.advanceTimersByTimeAsync(0);
    };
    const signedIn = (remaining) => ({ userId, remaining });
    const signedOut = { userId: null, remaining: null };

    const session = () => actor.getSnapshot().value.session;
    const pending = () => requests.map(({ method }) => method);

    beforeEach(() => {
        vi.useFakeTimers();
        userId = faker.string.uuid();
        requests = [];
        resume = vi.fn();
        reload = vi.fn();

        actor = createActor(sessionMachine.provide({
            actors: { fetchInfo: request('GET'), extend: request('POST') },
            actions: { resume, reload },
        }), { input: { userId } }).start();
    });

    afterEach(() => {
        actor.stop();
        vi.useRealTimers();
    });

    it('checks again shortly before the warning', async () => {
        actor.send({ type: 'CHECK' });
        await answer(0, signedIn(1000));

        expect(session()).toBe('waiting');
        expect(resume).toHaveBeenCalled();

        await vi.advanceTimersByTimeAsync(879 * 1000);
        expect(pending()).toEqual([]);

        await vi.advanceTimersByTimeAsync(1000);
        expect(pending()).toEqual([ 'GET' ]);

        await answer(0, signedIn(120));
        expect(session()).toEqual({ warning: 'shown' });
    });

    it('caps the time between checks', async () => {
        actor.send({ type: 'CHECK' });
        await answer(0, signedIn(10 * 60 * 60));

        await vi.advanceTimersByTimeAsync(60 * 60 * 1000);
        expect(pending()).toEqual([ 'GET' ]);
    });

    it('doesn\'t schedule a check when the session doesn\'t expire', async () => {
        actor.send({ type: 'CHECK' });
        await answer(0, signedIn(null));

        expect(session()).toBe('noExpiry');

        await vi.advanceTimersByTimeAsync(24 * 60 * 60 * 1000);
        expect(pending()).toEqual([]);
    });

    it('uses only the latest check', async () => {
        actor.send({ type: 'CHECK' });
        actor.send({ type: 'CHECK' });
        expect(pending()).toEqual([ 'GET', 'GET' ]);

        await answer(0, signedOut);
        expect(session()).toBe('unknown');

        await answer(0, signedIn(1000));
        expect(session()).toBe('waiting');
    });

    it('replaces a check with keeping them signed in', async () => {
        actor.send({ type: 'CHECK' });
        await answer(0, signedIn(100));

        actor.send({ type: 'CHECK' });
        actor.send({ type: 'EXTEND' });
        expect(pending()).toEqual([ 'GET', 'POST' ]);

        await answer(0, signedIn(5));
        expect(session()).toEqual({ warning: 'shown' });

        await answer(0, signedIn(1800));
        expect(session()).toBe('waiting');
    });

    it('checks when the warning runs out while keeping them signed in', async () => {
        actor.send({ type: 'CHECK' });
        await answer(0, signedIn(100));

        actor.send({ type: 'EXTEND' });
        await vi.advanceTimersByTimeAsync(100 * 1000);
        expect(pending()).toEqual([ 'POST', 'GET' ]);

        await answer(0, signedIn(1800));
        expect(session()).toBe('expiring');

        await answer(0, signedOut);
        expect(session()).toEqual({ signedOut: 'modal' });
    });

    it('keeps the warning dismissed when checked again', async () => {
        actor.send({ type: 'CHECK' });
        await answer(0, signedIn(100));
        actor.send({ type: 'DISMISS_WARNING' });

        actor.send({ type: 'CHECK' });
        await answer(0, signedIn(90));
        expect(session()).toEqual({ warning: 'dismissed' });
    });

    it('checks once when the warning runs out & retries a failure', async () => {
        actor.send({ type: 'CHECK' });
        await answer(0, signedIn(100));

        await vi.advanceTimersByTimeAsync(100 * 1000);
        expect(session()).toBe('expiring');

        await vi.advanceTimersByTimeAsync(5 * 1000);
        expect(pending()).toEqual([ 'GET' ]);

        await answer(0, new SessionInfoError(0));
        expect(session()).toBe('retrying');
        expect(logError).toHaveBeenCalledOnce();

        await vi.advanceTimersByTimeAsync(60 * 1000);
        expect(pending()).toEqual([ 'GET' ]);

        await answer(0, signedOut);
        expect(session()).toEqual({ signedOut: 'modal' });
    });

    it('keeps the warning up when keeping them signed in fails', async () => {
        actor.send({ type: 'CHECK' });
        await answer(0, signedIn(100));

        actor.send({ type: 'EXTEND' });
        await answer(0, new SessionInfoError(0));

        expect(session()).toEqual({ warning: 'shown' });
    });

    it('doesn\'t log server errors', async () => {
        actor.send({ type: 'CHECK' });
        await answer(0, new SessionInfoError(503));

        expect(session()).toBe('retrying');
        expect(logError).not.toHaveBeenCalled();
    });

    it('pauses during maintenance', async () => {
        actor.send({ type: 'CHECK' });
        await answer(0, signedIn(100));

        actor.send({ type: 'CHECK' });
        await answer(0, new MaintenanceError());

        expect(session()).toBe('paused');
        expect(logError).not.toHaveBeenCalled();

        await vi.advanceTimersByTimeAsync(60 * 60 * 1000);
        expect(pending()).toEqual([]);
    });

    it('reopens the signed out modal on the next held request', async () => {
        actor.send({ type: 'SIGNED_OUT' });
        expect(session()).toEqual({ signedOut: 'modal' });

        actor.send({ type: 'DISMISS_SIGNED_OUT' });
        expect(session()).toEqual({ signedOut: 'banner' });

        actor.send({ type: 'SIGNED_OUT' });
        expect(session()).toEqual({ signedOut: 'modal' });
    });

    it('tells them they\'re still signed out', async () => {
        actor.send({ type: 'CHECK' });
        await answer(0, signedOut);
        expect(actor.getSnapshot().context.stillSignedOut).toBe(false);

        actor.send({ type: 'CHECK' });
        await answer(0, signedOut);
        expect(actor.getSnapshot().context.stillSignedOut).toBe(true);

        actor.send({ type: 'CHECK' });
        await answer(0, signedIn(1800));
        expect(session()).toBe('waiting');
        expect(resume).toHaveBeenCalled();
    });

    it('retries a failed check while signed out, keeping it dismissed', async () => {
        actor.send({ type: 'SIGNED_OUT' });
        actor.send({ type: 'DISMISS_SIGNED_OUT' });
        actor.send({ type: 'CHECK' });
        await answer(0, new SessionInfoError(0));

        expect(session()).toEqual({ signedOut: 'banner' });
        expect(pending()).toEqual([]);

        await vi.advanceTimersByTimeAsync(60 * 1000);
        expect(pending()).toEqual([ 'GET' ]);

        await answer(0, new SessionInfoError(503));
        expect(session()).toEqual({ signedOut: 'banner' });

        await vi.advanceTimersByTimeAsync(60 * 1000);
        await answer(0, signedIn(1800));
        expect(session()).toBe('waiting');
        expect(resume).toHaveBeenCalled();
    });

    it('cancels the retry once signed back in', async () => {
        actor.send({ type: 'SIGNED_OUT' });
        actor.send({ type: 'CHECK' });
        await answer(0, new SessionInfoError(0));

        actor.send({ type: 'CHECK' });
        await answer(0, signedIn(1800));

        await vi.advanceTimersByTimeAsync(60 * 1000);
        expect(pending()).toEqual([]);
    });

    it('checks on return only when it has been a while, or they are signed out', async () => {
        actor.send({ type: 'CHECK' });
        await answer(0, signedIn(1800));

        actor.send({ type: 'RETURNED' });
        expect(pending()).toEqual([]);

        await vi.advanceTimersByTimeAsync(5 * 60 * 1000);
        actor.send({ type: 'RETURNED' });
        expect(pending()).toEqual([ 'GET' ]);
        await answer(0, signedOut);

        actor.send({ type: 'RETURNED' });
        expect(pending()).toEqual([ 'GET' ]);
    });

    it('reloads when someone else has signed in', async () => {
        actor.send({ type: 'CHECK' });
        await answer(0, { userId: faker.string.uuid(), remaining: 1800 });

        expect(reload).toHaveBeenCalled();
        expect(resume).not.toHaveBeenCalled();
    });
});
