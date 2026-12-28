/** @aiPurpose Public maintenance capabilities, results and browser presentation helpers. */
export type { AdminSystemActions, AdminSystemActionResult, AdminPurgeCountResult, AdminEdgeHtmlPurgeResult, AdminSystemActionAvailability } from "./contracts";
export type { AdminSystemDependencies } from "./ports";
export { createAdminSystemActions } from "./service";
export { formatAdminSystemActionFeedback, localizeAdminSystemActionError } from "./presentation";
export { createKvPageCacheStore } from "./adapters";
