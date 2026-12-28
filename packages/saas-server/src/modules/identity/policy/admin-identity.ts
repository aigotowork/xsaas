/** @aiPurpose Bound staff identity reads and browser-visible device metadata. */
export const ADMIN_IDENTITY_LIMITS = {
  sessionsPerPage: 20,
  maxSessionPage: 10_000,
  diagnosticItems: 20,
  userAgentLength: 512,
  ipAddressLength: 100,
} as const;
