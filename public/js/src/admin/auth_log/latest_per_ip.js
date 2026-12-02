// the IDs of the first entry for each IP address in a list of auth logs, newest first,
// so a copy button's only shown on the latest entry for each
export const latestAuthLogIdsPerIp = (authLogs) => {
    const latest = new Map();

    for (const { authLogId, ipAddress } of authLogs) {
        if (!latest.has(ipAddress)) {
            latest.set(ipAddress, authLogId);
        }
    }

    return new Set(latest.values());
};
