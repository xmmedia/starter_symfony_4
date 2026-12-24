import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { faker } from '@faker-js/faker';
import SessionExpired from '@/common/session_expired.vue';
import { GraphQlErrorCodes } from '@/common/lib';
import { endMaintenance, startMaintenance } from '@/common/maintenance';
import { resumeSession, sessionLink, setSessionStore } from '@/common/session';
import { run } from '@tests/helpers/apollo_link';
import { restoreDomStubs, stubDom } from '@tests/helpers/components_dom';
import { createTestRouter } from '@tests/helpers/router';
import { buttonByText } from '@tests/helpers/wrapper';

// how long the modal takes to close
const MODAL_CLOSE = 1000;

describe('SessionExpired', () => {
    let user;
    let sessionInfo;

    const signedIn = (remaining) => ({ userId: user.userId, remaining });
    const signedOut = { userId: null, remaining: null };
    const tick = (ms = 0) => vi.advanceTimersByTimeAsync(ms);
    // the methods of the requests to /session-info so far
    const requests = () => fetch.mock.calls.map(([ , { method } ]) => method);

    const mountSessionExpired = async ({ loggedIn = true, path = null } = {}) => {
        setSessionStore({ loggedIn, user: loggedIn ? user : null });
        const router = await createTestRouter();
        if (path) {
            await router.push(path);
        }
        const wrapper = mount(SessionExpired, { attachTo: document.body, global: { plugins: [ router ] } });
        await tick();

        return wrapper;
    };
    // a request that's rejected as they're signed out, then answered once it's re-sent
    const holdRequest = async () => {
        const request = run(sessionLink, [
            { result: { data: null, errors: [ { extensions: { code: GraphQlErrorCodes.UNAUTHENTICATED } } ] } },
            { result: { data: { Me: { userId: user.userId } } } },
        ]);
        await tick();

        return request;
    };
    const returnToWindow = async () => {
        window.dispatchEvent(new Event('focus'));
        await tick();
    };

    beforeAll(stubDom);
    afterAll(restoreDomStubs);

    beforeEach(() => {
        vi.useFakeTimers();
        user = { userId: faker.string.uuid(), email: faker.internet.email(), isImpersonating: false };
        sessionInfo = signedIn(24 * 60);
        vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, status: 200, json: async () => sessionInfo })));
    });

    afterEach(() => {
        endMaintenance();
        resumeSession();
        setSessionStore(null);
        vi.useRealTimers();
    });

    it('checks the session when the page loads & shows nothing while it isn\'t expiring', async () => {
        const wrapper = await mountSessionExpired();

        expect(requests()).toEqual([ 'GET' ]);
        expect(wrapper.text()).toBe('');
    });

    it('doesn\'t check when they aren\'t signed in', async () => {
        await mountSessionExpired({ loggedIn: false });
        await returnToWindow();

        expect(requests()).toEqual([]);
    });

    describe('the warning', () => {
        beforeEach(() => {
            sessionInfo = signedIn(120);
        });

        it('counts down', async () => {
            const wrapper = await mountSessionExpired();
            const progress = wrapper.get('[role="progressbar"]');

            expect(wrapper.text()).toContain('You\'ll be signed out in 2:00');
            expect(progress.attributes('aria-valuenow')).toBe('120');
            expect(progress.get('div').attributes('style')).toContain('width: 100%');

            await tick(60 * 1000);

            expect(wrapper.text()).toContain('You\'ll be signed out in 1:00');
            expect(progress.attributes('aria-valuenow')).toBe('60');
            expect(progress.get('div').attributes('style')).toContain('width: 50%');

            await tick(55 * 1000);

            expect(wrapper.text()).toContain('You\'ll be signed out in 0:05');
        });

        it('keeps them signed in', async () => {
            const wrapper = await mountSessionExpired();

            sessionInfo = signedIn(24 * 60);
            await buttonByText(wrapper, 'Keep me signed in').trigger('click');
            await tick();

            expect(requests()).toEqual([ 'GET', 'POST' ]);
            expect(wrapper.text()).toBe('');
        });

        it('stays closed once it\'s dismissed, until they\'re signed out', async () => {
            const wrapper = await mountSessionExpired();

            await wrapper.get('.modal-close-button').trigger('click');
            await tick(60 * 1000);

            expect(wrapper.text()).toBe('');

            sessionInfo = signedOut;
            await tick(60 * 1000);

            expect(wrapper.text()).toContain('You\'ve been signed out');
        });
    });

    describe('when they\'ve been signed out', () => {
        beforeEach(() => {
            sessionInfo = signedOut;
        });

        it('links to sign in with their email, returning to the page they\'re on', async () => {
            const path = '/home?q=' + faker.lorem.word();
            const wrapper = await mountSessionExpired({ path });
            const url = new URL(wrapper.get('a').attributes('href'), window.location.origin);

            expect(url.pathname).toBe('/login');
            expect(url.searchParams.get('_target_path')).toBe(path);
            expect(url.searchParams.get('email')).toBe(user.email);
            expect(wrapper.get('a').attributes('target')).toBe('_blank');
        });

        it('leaves out the email when they\'re impersonating, as they sign in as themselves', async () => {
            user.isImpersonating = true;
            const wrapper = await mountSessionExpired();

            expect(wrapper.get('a').attributes('href')).toBe('/login?_target_path=%2Fhome');
        });

        it('says they\'re still signed out when they continue without signing in', async () => {
            const wrapper = await mountSessionExpired();
            expect(wrapper.text()).not.toContain('You\'re still signed out.');

            await buttonByText(wrapper, 'Continue').trigger('click');
            await tick();

            expect(wrapper.text()).toContain('You\'re still signed out.');
        });

        it('shows a banner once the modal\'s dismissed, which can continue too', async () => {
            const wrapper = await mountSessionExpired();

            // a second Escape closes a dialog that doesn't allow it
            wrapper.get('dialog').element.close();
            await tick(MODAL_CLOSE);

            expect(wrapper.find('dialog').exists()).toBe(false);
            expect(wrapper.get('[role="alert"]').text()).toContain('Sign in again to continue.');

            sessionInfo = signedIn(24 * 60);
            await buttonByText(wrapper, 'Continue').trigger('click');
            await tick();

            expect(wrapper.text()).toBe('');
        });
    });

    it('opens when a request\'s held & sends it again once they\'re back', async () => {
        const wrapper = await mountSessionExpired();
        const request = await holdRequest();

        expect(wrapper.text()).toContain('You\'ve been signed out');
        expect(request.next).not.toHaveBeenCalled();

        await returnToWindow();

        expect(wrapper.text()).toBe('');
        expect(request.next).toHaveBeenCalledWith({ data: { Me: { userId: user.userId } } });
    });

    describe('when they return to the window', () => {
        it('checks only if it\'s been a while', async () => {
            await mountSessionExpired();

            await returnToWindow();
            expect(requests()).toHaveLength(1);

            await tick(5 * 60 * 1000);
            await returnToWindow();
            expect(requests()).toHaveLength(2);
        });

        it('doesn\'t check while the page is hidden', async () => {
            await mountSessionExpired();
            await tick(5 * 60 * 1000);

            vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
            document.dispatchEvent(new Event('visibilitychange'));
            await tick();

            expect(requests()).toHaveLength(1);
        });

        it('doesn\'t check once it\'s unmounted', async () => {
            const wrapper = await mountSessionExpired();
            await tick(5 * 60 * 1000);

            wrapper.unmount();
            await returnToWindow();

            expect(requests()).toHaveLength(1);
        });
    });

    it('is hidden during maintenance, then checks again without having been dismissed', async () => {
        sessionInfo = signedOut;
        const wrapper = await mountSessionExpired();

        startMaintenance({ message: faker.lorem.sentence(), until: null });
        await tick(MODAL_CLOSE);
        expect(wrapper.text()).toBe('');

        await returnToWindow();
        expect(requests()).toHaveLength(1);

        endMaintenance();
        await tick();

        expect(requests()).toHaveLength(2);
        expect(wrapper.find('dialog').exists()).toBe(true);
    });
});
