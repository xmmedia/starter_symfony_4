import { describe, expect, it } from 'vitest';
import { faker } from '@faker-js/faker';
import { latestAuthLogIdsPerIp } from '@/admin/auth_log/latest_per_ip';

const authLog = (ipAddress) => ({ authLogId: faker.string.uuid(), ipAddress });

describe('latestAuthLogIdsPerIp', () => {
    it('picks the first (newest) entry for each IP', () => {
        const ip1 = faker.internet.ipv4();
        const ip2 = faker.internet.ipv6();
        const logs = [ authLog(ip1), authLog(ip2), authLog(ip1), authLog(ip2), authLog(ip1) ];

        expect(latestAuthLogIdsPerIp(logs)).toEqual(new Set([ logs[0].authLogId, logs[1].authLogId ]));
    });

    it('returns every entry when the IPs are all different', () => {
        const logs = [ authLog(faker.internet.ipv4()), authLog(faker.internet.ipv6()) ];

        expect(latestAuthLogIdsPerIp(logs)).toEqual(new Set(logs.map(({ authLogId }) => authLogId)));
    });

    it('returns nothing for no entries', () => {
        expect(latestAuthLogIdsPerIp([]).size).toBe(0);
    });
});
