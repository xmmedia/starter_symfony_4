import { and, assign, cancel, fromPromise, not, or, raise, setup, stateIn } from 'xstate';
import { logError } from '@/common/lib';
import { MaintenanceError } from '@/common/maintenance';
import { extendSession, fetchSessionInfo, resumeSession, SessionInfoError } from '@/common/session';

// how long before the session expires to warn them
export const WARNING_SECONDS = 120;
// timers drift & pause while the computer's asleep, so don't wait too long between checks
const MAX_CHECK_INTERVAL = 60 * 60;
const RETRY_INTERVAL = 60;
// when they come back to the window, only check if it's been this long. Otherwise their next
// request finds out they've been signed out (it's held & the modal opened)
const RETURN_CHECK_INTERVAL = 5 * 60;

const signedInActions = [ 'setExpiresAt', 'resume' ];

/**
 * Two regions:
 * - session: what they're shown & when to check next. Changes only on a request's result, so a
 *   check doesn't hide the warning while it's in flight.
 * - request: the request in flight, if any. Only one at a time: a newer request replaces the one in
 *   flight, so a stale result is never used. Returning to the window doesn't check while one's in flight.
 */
export const sessionMachine = setup({
    actors: {
        fetchInfo: fromPromise(() => fetchSessionInfo()),
        extend: fromPromise(() => extendSession()),
    },
    guards: {
        noUser: ({ event }) => null === event.info.userId,
        // signed in as someone else: the page & any held requests belong to the previous user
        otherUser: ({ context, event }) => event.info.userId !== context.userId,
        // doesn't expire (remember-me)
        noExpiry: ({ event }) => null === event.info.remaining,
        beforeWarning: ({ event }) => event.info.remaining > WARNING_SECONDS,
        maintenance: ({ event }) => event.error instanceof MaintenanceError,
        dueOnReturn: ({ context }) => Date.now() - context.lastChecked >= RETURN_CHECK_INTERVAL * 1000,
    },
    actions: {
        check: raise({ type: 'CHECK' }),
        // with an ID, so it can be cancelled when it's no longer needed
        retryLater: raise({ type: 'CHECK' }, { id: 'retry', delay: 'retry' }),
        cancelRetry: cancel('retry'),
        setChecked: assign({ lastChecked: () => Date.now() }),
        setExpiresAt: assign({ expiresAt: ({ event }) => Date.now() + event.info.remaining * 1000 }),
        resume: () => resumeSession(),
        reload: () => window.location.reload(),
        raiseInfo: raise(({ event }) => ({ type: 'INFO', info: event.output })),
        raiseFailed: raise(({ event }) => ({ type: 'FAILED', error: event.error })),
        logFailure: ({ event }) => {
            // a server error is reported by the backend & is retried every minute in every open tab,
            // so it would flood Sentry during an outage
            if (!(event.error instanceof SessionInfoError && 500 <= event.error.status)) {
                logError(event.error);
            }
        },
    },
    delays: {
        // checks again shortly before they're due to be warned, as activity in another tab extends the session
        untilWarning: ({ context }) => {
            return Math.min(context.expiresAt - Date.now() - WARNING_SECONDS * 1000, MAX_CHECK_INTERVAL * 1000);
        },
        untilExpiry: ({ context }) => Math.max(1000, context.expiresAt - Date.now()),
        retry: RETRY_INTERVAL * 1000,
    },
}).createMachine({
    id: 'sessionExpired',
    type: 'parallel',
    context: ({ input }) => ({
        // who's signed in, from the root store
        userId: input.userId,
        // in ms
        expiresAt: null,
        lastChecked: 0,
        stillSignedOut: false,
    }),
    states: {
        session: {
            initial: 'unknown',
            on: {
                INFO: [
                    {
                        guard: and([ 'noUser', stateIn({ session: 'signedOut' }) ]),
                        target: '.signedOut.modal',
                        actions: assign({ stillSignedOut: true }),
                    },
                    // the modal, even if they'd dismissed it before maintenance
                    {
                        guard: 'noUser',
                        target: '.signedOut',
                        actions: assign({ stillSignedOut: false }),
                    },
                    { guard: 'otherUser', actions: 'reload' },
                    { guard: 'noExpiry', target: '.noExpiry', actions: 'resume' },
                    { guard: 'beforeWarning', target: '.waiting', reenter: true, actions: signedInActions },
                    // keep it dismissed when it's checked again, such as when they return to the window.
                    // Dismissing it is for this countdown only: once it's left the warning (it ran out or
                    // maintenance started) a new one is shown, as they've likely been away. On purpose
                    {
                        guard: stateIn({ session: { warning: 'dismissed' } }),
                        target: '.warning.dismissed',
                        reenter: true,
                        actions: signedInActions,
                    },
                    { target: '.warning', reenter: true, actions: signedInActions },
                ],
                FAILED: [
                    // it can't be checked or extended until it's over, when it's checked again (see below)
                    { guard: 'maintenance', target: '.paused' },
                    { target: '.retrying', reenter: true, actions: 'logFailure' },
                ],
                // a request was held
                SIGNED_OUT: {
                    target: '.signedOut',
                    actions: assign({ stillSignedOut: false }),
                },
            },
            states: {
                // before the first check
                unknown: {},
                noExpiry: {},
                waiting: {
                    after: { untilWarning: { actions: 'check' } },
                },
                warning: {
                    initial: 'shown',
                    after: { untilExpiry: 'expiring' },
                    on: {
                        // the warning stays up & it's checked again when it runs out
                        FAILED: { guard: not('maintenance'), actions: 'logFailure' },
                    },
                    states: {
                        shown: {
                            on: { DISMISS_WARNING: 'dismissed' },
                        },
                        dismissed: {},
                    },
                },
                signedOut: {
                    initial: 'modal',
                    // a retry isn't needed once it's been checked
                    exit: 'cancelRetry',
                    on: {
                        // leave it showing & try again, as they may have signed back in in another tab.
                        // Without leaving the state, so a dismissed modal stays dismissed
                        FAILED: {
                            guard: not('maintenance'),
                            actions: [ 'logFailure', 'cancelRetry', 'retryLater' ],
                        },
                        // the modal can be dismissed (a second Escape can't be prevented), so it's reopened
                        // on the next held request
                        SIGNED_OUT: '.modal',
                    },
                    states: {
                        modal: {
                            on: { DISMISS_SIGNED_OUT: 'banner' },
                        },
                        banner: {},
                    },
                },
                // checking now the warning's run out. A failure is retried
                expiring: {
                    entry: 'check',
                },
                retrying: {
                    after: { retry: { actions: 'check' } },
                },
                paused: {},
            },
        },
        request: {
            initial: 'idle',
            states: {
                idle: {
                    on: {
                        CHECK: 'fetching',
                        EXTEND: 'extending',
                        // while signed out, always check: they may have signed back in in another tab
                        RETURNED: {
                            guard: or([ stateIn({ session: 'signedOut' }), 'dueOnReturn' ]),
                            target: 'fetching',
                        },
                    },
                },
                fetching: {
                    entry: 'setChecked',
                    invoke: {
                        src: 'fetchInfo',
                        onDone: { target: 'idle', actions: 'raiseInfo' },
                        onError: { target: 'idle', actions: 'raiseFailed' },
                    },
                    on: {
                        CHECK: { target: 'fetching', reenter: true },
                        EXTEND: 'extending',
                    },
                },
                extending: {
                    entry: 'setChecked',
                    invoke: {
                        src: 'extend',
                        onDone: { target: 'idle', actions: 'raiseInfo' },
                        onError: { target: 'idle', actions: 'raiseFailed' },
                    },
                    on: {
                        // a check that's due (eg the warning's run out) replaces it, so it's not lost if
                        // the request never finishes. The POST has usually reached the server by then,
                        // so the check sees the session it extended
                        CHECK: 'fetching',
                    },
                },
            },
        },
    },
});
