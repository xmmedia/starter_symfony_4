import { beforeEach, describe, expect, it, vi } from 'vitest';

// the token's generated once per page load, so each test gets a fresh module
const loadCsrf = async () => {
    vi.resetModules();

    return import('@/common/csrf');
};

const clearCookies = () => {
    document.cookie.split('; ').filter(Boolean).forEach((cookie) => {
        document.cookie = `${cookie.split('=')[0]}=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT`;
    });
};

describe('csrf', () => {
    beforeEach(() => {
        clearCookies();
    });

    it('signs out with the cookie name as the token', async () => {
        const { logoutUrl } = await loadCsrf();

        expect(logoutUrl).toBe('/logout?_csrf_token=csrf-token');
    });

    it('makes a 24 character token without padding', async () => {
        const { csrfToken } = await loadCsrf();

        expect(csrfToken()).toMatch(/^[A-Za-z0-9+/]{24}$/);
    });

    it('keeps the same token', async () => {
        const { csrfToken } = await loadCsrf();

        expect(csrfToken()).toBe(csrfToken());
    });

    it('sets the token as a cookie', async () => {
        // all zeros encode to letters only, so the cookie name is always valid here
        vi.spyOn(crypto, 'getRandomValues').mockImplementation((array) => array);
        const { csrfToken } = await loadCsrf();

        const token = csrfToken();

        expect(document.cookie).toContain(`csrf-token_${token}=csrf-token`);
    });

    it('sets the cookie again each time, as Symfony clears it once used', async () => {
        vi.spyOn(crypto, 'getRandomValues').mockImplementation((array) => array);
        const { csrfToken } = await loadCsrf();
        const token = csrfToken();

        clearCookies();
        csrfToken();

        expect(document.cookie).toContain(`csrf-token_${token}=csrf-token`);
    });
});
