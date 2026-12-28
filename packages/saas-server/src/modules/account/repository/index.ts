/** @aiPurpose Expose optional staff account administration storage. */
export { createBlockedEmailRepo } from "./blocked-emails";
export { createAccountBanRepo } from "./ban";
export { createAdminApiKeyRepo } from "./api-keys";
export { createUserCredentialRepo } from "./credentials";
export type { BlockedEmailRepo, AccountBanRepo, AdminApiKeyRepo, UserCredentialRepo } from "./contracts";
