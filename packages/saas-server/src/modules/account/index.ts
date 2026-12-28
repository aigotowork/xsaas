/** @aiPurpose Expose personal account policy, contracts and explicit adapters. */
export type { AccountService, AccountProfile, AccountSessions, AccountRecovery } from "./contracts";
export type { SelfSessionView } from "./model";
export type { AccountDependencies, AccountAccess, AccountProfileEffects, AccountRecoveryDependencies, AccountRecoveryAuth } from "./ports";
export { createAccountService } from "./service";
export { createAccountRecovery } from "./reset-password";
