/**
 * Whether the entry is for impersonation. Its email is the impersonated user's, not the user's (& only when it
 * started), so it can't be shown for the user when they've been deleted.
 */
export const isImpersonation = ({ eventType }) => [
    'IMPERSONATION_STARTED',
    'IMPERSONATION_ENDED',
].includes(eventType);
