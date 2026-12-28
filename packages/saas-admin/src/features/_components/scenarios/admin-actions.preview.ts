/** @aiPurpose Replace generated Actions at the Storybook boundary; unconfigured effects fail closed. */
import { fn } from "storybook/test";
import { featureOverrideActionFixture as updateFeatureOverrideAction } from "../../config/_components/config.fixture.ts";
export { updateFeatureOverrideAction };

/** @aiPurpose Isolate adminDeleteBlockedEmailAction from providers. @aiUsage Configure its typed response in a scene before rendering. */
export const adminDeleteBlockedEmailAction = fn<typeof import("@xsaas/app/generated/browser/admin-blocked-emails.ts").adminDeleteBlockedEmailAction>().mockRejectedValue(new Error("Unconfigured admin scene action: adminDeleteBlockedEmailAction"));

/** @aiPurpose Isolate adminDeleteMailContentAction from providers. @aiUsage Configure its typed response in a scene before rendering. */
export const adminDeleteMailContentAction = fn<typeof import("@xsaas/app/generated/browser/mail-admin.ts").adminDeleteMailContentAction>().mockRejectedValue(new Error("Unconfigured admin scene action: adminDeleteMailContentAction"));

/** @aiPurpose Isolate adminFindMailRequestAction from providers. @aiUsage Configure its typed response in a scene before rendering. */
export const adminFindMailRequestAction = fn<typeof import("@xsaas/app/generated/browser/mail-admin.ts").adminFindMailRequestAction>().mockRejectedValue(new Error("Unconfigured admin scene action: adminFindMailRequestAction"));

/** @aiPurpose Isolate adminFindNotificationByRequestAction from providers. @aiUsage Configure its typed response in a scene before rendering. */
export const adminFindNotificationByRequestAction = fn<typeof import("@xsaas/app/generated/browser/notification-admin.ts").adminFindNotificationByRequestAction>().mockRejectedValue(new Error("Unconfigured admin scene action: adminFindNotificationByRequestAction"));

/** @aiPurpose Isolate adminPreviewNotificationRecipientsAction from providers. @aiUsage Configure its typed response in a scene before rendering. */
export const adminPreviewNotificationRecipientsAction = fn<typeof import("@xsaas/app/generated/browser/notification-admin.ts").adminPreviewNotificationRecipientsAction>().mockRejectedValue(new Error("Unconfigured admin scene action: adminPreviewNotificationRecipientsAction"));

/** @aiPurpose Isolate adminRemoveTeamMemberAction from providers. @aiUsage Configure its typed response in a scene before rendering. */
export const adminRemoveTeamMemberAction = fn<typeof import("@xsaas/app/generated/browser/administration.ts").adminRemoveTeamMemberAction>().mockRejectedValue(new Error("Unconfigured admin scene action: adminRemoveTeamMemberAction"));

/** @aiPurpose Isolate adminRetryMailWorkAction from providers. @aiUsage Configure its typed response in a scene before rendering. */
export const adminRetryMailWorkAction = fn<typeof import("@xsaas/app/generated/browser/mail-admin.ts").adminRetryMailWorkAction>().mockRejectedValue(new Error("Unconfigured admin scene action: adminRetryMailWorkAction"));

/** @aiPurpose Isolate adminSendNotificationAction from providers. @aiUsage Configure its typed response in a scene before rendering. */
export const adminSendNotificationAction = fn<typeof import("@xsaas/app/generated/browser/notification-admin.ts").adminSendNotificationAction>().mockRejectedValue(new Error("Unconfigured admin scene action: adminSendNotificationAction"));

/** @aiPurpose Isolate banUserAction from providers. @aiUsage Configure its typed response in a scene before rendering. */
export const banUserAction = fn<typeof import("@xsaas/app/generated/browser/administration.ts").banUserAction>().mockRejectedValue(new Error("Unconfigured admin scene action: banUserAction"));

/** @aiPurpose Isolate countMatchingUsersAction from providers. @aiUsage Configure its typed response in a scene before rendering. */
export const countMatchingUsersAction = fn<typeof import("@xsaas/app/generated/browser/administration.ts").countMatchingUsersAction>().mockRejectedValue(new Error("Unconfigured admin scene action: countMatchingUsersAction"));

/** @aiPurpose Isolate createAdminApiKeyAction from providers. @aiUsage Configure its typed response in a scene before rendering. */
export const createAdminApiKeyAction = fn<typeof import("@xsaas/app/generated/browser/administration.ts").createAdminApiKeyAction>().mockRejectedValue(new Error("Unconfigured admin scene action: createAdminApiKeyAction"));

/** @aiPurpose Isolate createBlockedEmailAction from providers. @aiUsage Configure its typed response in a scene before rendering. */
export const createBlockedEmailAction = fn<typeof import("@xsaas/app/generated/browser/administration.ts").createBlockedEmailAction>().mockRejectedValue(new Error("Unconfigured admin scene action: createBlockedEmailAction"));

/** @aiPurpose Isolate deleteOAuthAppAction from providers. @aiUsage Configure its typed response in a scene before rendering. */
export const deleteOAuthAppAction = fn<typeof import("@xsaas/app/generated/browser/administration.ts").deleteOAuthAppAction>().mockRejectedValue(new Error("Unconfigured admin scene action: deleteOAuthAppAction"));

/** @aiPurpose Isolate getBlockedEmailsAction from providers. @aiUsage Configure its typed response in a scene before rendering. */
export const getBlockedEmailsAction = fn<typeof import("@xsaas/app/generated/browser/administration.ts").getBlockedEmailsAction>().mockRejectedValue(new Error("Unconfigured admin scene action: getBlockedEmailsAction"));

/** @aiPurpose Isolate getOAuthAppsAction from providers. @aiUsage Configure its typed response in a scene before rendering. */
export const getOAuthAppsAction = fn<typeof import("@xsaas/app/generated/browser/administration.ts").getOAuthAppsAction>().mockRejectedValue(new Error("Unconfigured admin scene action: getOAuthAppsAction"));

/** @aiPurpose Isolate getTeamsAction from providers. @aiUsage Configure its typed response in a scene before rendering. */
export const getTeamsAction = fn<typeof import("@xsaas/app/generated/browser/administration.ts").getTeamsAction>().mockRejectedValue(new Error("Unconfigured admin scene action: getTeamsAction"));

/** @aiPurpose Isolate getUsersAction from providers. @aiUsage Configure its typed response in a scene before rendering. */
export const getUsersAction = fn<typeof import("@xsaas/app/generated/browser/administration.ts").getUsersAction>().mockRejectedValue(new Error("Unconfigured admin scene action: getUsersAction"));

/** @aiPurpose Isolate listAdminUserSessionsAction from providers. @aiUsage Configure its typed response in a scene before rendering. */
export const listAdminUserSessionsAction = fn<typeof import("@xsaas/app/generated/browser/admin-identity.ts").listAdminUserSessionsAction>().mockRejectedValue(new Error("Unconfigured admin scene action: listAdminUserSessionsAction"));

/** @aiPurpose Isolate removeUserFromTeamAction from providers. @aiUsage Configure its typed response in a scene before rendering. */
export const removeUserFromTeamAction = fn<typeof import("@xsaas/app/generated/browser/administration.ts").removeUserFromTeamAction>().mockRejectedValue(new Error("Unconfigured admin scene action: removeUserFromTeamAction"));

/** @aiPurpose Isolate revokeAdminApiKeyAction from providers. @aiUsage Configure its typed response in a scene before rendering. */
export const revokeAdminApiKeyAction = fn<typeof import("@xsaas/app/generated/browser/administration.ts").revokeAdminApiKeyAction>().mockRejectedValue(new Error("Unconfigured admin scene action: revokeAdminApiKeyAction"));

/** @aiPurpose Isolate revokeAdminOAuthGrantAction from providers. @aiUsage Configure its typed response in a scene before rendering. */
export const revokeAdminOAuthGrantAction = fn<typeof import("@xsaas/app/generated/browser/administration.ts").revokeAdminOAuthGrantAction>().mockRejectedValue(new Error("Unconfigured admin scene action: revokeAdminOAuthGrantAction"));

/** @aiPurpose Isolate revokeAdminUserSessionAction from providers. @aiUsage Configure its typed response in a scene before rendering. */
export const revokeAdminUserSessionAction = fn<typeof import("@xsaas/app/generated/browser/admin-identity.ts").revokeAdminUserSessionAction>().mockRejectedValue(new Error("Unconfigured admin scene action: revokeAdminUserSessionAction"));

/** @aiPurpose Isolate revokeCustomerApiKeyAction from providers. @aiUsage Configure its typed response in a scene before rendering. */
export const revokeCustomerApiKeyAction = fn<typeof import("@xsaas/app/generated/browser/administration.ts").revokeCustomerApiKeyAction>().mockRejectedValue(new Error("Unconfigured admin scene action: revokeCustomerApiKeyAction"));

/** @aiPurpose Isolate revokeUserConnectedAppAction from providers. @aiUsage Configure its typed response in a scene before rendering. */
export const revokeUserConnectedAppAction = fn<typeof import("@xsaas/app/generated/browser/administration.ts").revokeUserConnectedAppAction>().mockRejectedValue(new Error("Unconfigured admin scene action: revokeUserConnectedAppAction"));

/** @aiPurpose Isolate runSystemAction from providers. @aiUsage Configure its typed response in a scene before rendering. */
export const runSystemAction = fn<typeof import("@xsaas/app/generated/browser/administration.ts").runSystemAction>().mockRejectedValue(new Error("Unconfigured admin scene action: runSystemAction"));

/** @aiPurpose Isolate sendEmailAction from providers. @aiUsage Configure its typed response in a scene before rendering. */
export const sendEmailAction = fn<typeof import("@xsaas/app/generated/browser/mail-compose.ts").sendEmailAction>().mockRejectedValue(new Error("Unconfigured admin scene action: sendEmailAction"));

/** @aiPurpose Isolate setOAuthAppVerifiedAction from providers. @aiUsage Configure its typed response in a scene before rendering. */
export const setOAuthAppVerifiedAction = fn<typeof import("@xsaas/app/generated/browser/administration.ts").setOAuthAppVerifiedAction>().mockRejectedValue(new Error("Unconfigured admin scene action: setOAuthAppVerifiedAction"));

/** @aiPurpose Isolate setTeamNameAction from providers. @aiUsage Configure its typed response in a scene before rendering. */
export const setTeamNameAction = fn<typeof import("@xsaas/app/generated/browser/administration.ts").setTeamNameAction>().mockRejectedValue(new Error("Unconfigured admin scene action: setTeamNameAction"));

/** @aiPurpose Isolate unbanUserAction from providers. @aiUsage Configure its typed response in a scene before rendering. */
export const unbanUserAction = fn<typeof import("@xsaas/app/generated/browser/administration.ts").unbanUserAction>().mockRejectedValue(new Error("Unconfigured admin scene action: unbanUserAction"));

/** @aiPurpose Reset all effects between scenes. @aiUsage The exclusive Storybook host calls this before each story. */
export function resetAdminSceneActions() {
  for (const action of [updateFeatureOverrideAction, adminDeleteBlockedEmailAction, adminDeleteMailContentAction, adminFindMailRequestAction, adminFindNotificationByRequestAction, adminPreviewNotificationRecipientsAction, adminRemoveTeamMemberAction, adminRetryMailWorkAction, adminSendNotificationAction, banUserAction, countMatchingUsersAction, createAdminApiKeyAction, createBlockedEmailAction, deleteOAuthAppAction, getBlockedEmailsAction, getOAuthAppsAction, getTeamsAction, getUsersAction, listAdminUserSessionsAction, removeUserFromTeamAction, revokeAdminApiKeyAction, revokeAdminOAuthGrantAction, revokeAdminUserSessionAction, revokeCustomerApiKeyAction, revokeUserConnectedAppAction, runSystemAction, sendEmailAction, setOAuthAppVerifiedAction, setTeamNameAction, unbanUserAction]) {
    action.mockReset().mockRejectedValue(new Error("Unconfigured admin scene action"));
  }
}
