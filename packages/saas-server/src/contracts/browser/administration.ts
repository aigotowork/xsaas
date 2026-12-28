/** @aiPurpose Declare private administration browser operations without publishing HTTP or credential endpoints. */
import { type } from "@orpc/contract";
import { browserOperation } from "@xsaas/saas-server/contracts/browser-operation.ts";

import { getUsersSchema, removeUserFromTeamSchema, revokeUserConnectedAppSchema, banUserSchema, unbanUserSchema } from "@xsaas/saas-server/modules/identity/schemas/admin-users.schema.ts";
import { getTeamsSchema, removeTeamMemberSchema, setTeamNameSchema } from "@xsaas/saas-server/modules/identity/schemas/admin-teams.schema.ts";
import { getBlockedEmailsSchema, countMatchingUsersSchema, createBlockedEmailSchema } from "@xsaas/saas-server/modules/identity/schemas/admin-blocked-emails.schema.ts";
import { listOAuthAppsSchema, oauthAppClientIdSchema, setOAuthAppVerifiedSchema, revokeOAuthGrantSchema } from "@xsaas/saas-server/modules/identity/schemas/oauth.schema.ts";
import { createAdminApiKeySchema, revokeAdminApiKeySchema } from "@xsaas/saas-server/modules/identity/schemas/admin-api-key.schema.ts";
import { revokeCustomerApiKeySchema } from "@xsaas/saas-server/modules/identity/schemas/admin-customer-api-key.schema.ts";
import { systemActionSchema } from "@xsaas/saas-server/contracts/schemas/system-action.schema.ts";
import { featureOverrideSchema } from "@xsaas/saas-server/contracts/schemas/feature-override.schema.ts";

import type { AdminUserPage, AdminBlockedEmailPage, AdminBlockedEmail, BanUserResult, UnbanUserResult, AdminApiKeyAdministration, UserCredentialAdministration } from "@xsaas/saas-server/modules/account/administration/index.ts";
import type { CreatedApiKey } from "@xsaas/saas-server/modules/api-keys/index.ts";
import type { AdminTeamPage } from "@xsaas/saas-server/modules/administration/teams/index.ts";
import type { FeatureOverride } from "@xsaas/app/config/features/contracts.ts";
import type { OAuthAppBrowserPage } from "./administration-types";

/** @aiPurpose Preserve native typed browser projections. @aiUsage Bind with implement; typed outputs are compile-time contracts, not runtime output validators. */
export const administrationContract = {
  getUsers: browserOperation({ operationId: "getUsers", serverAction: "administration", auth: "admin", input: getUsersSchema, output: type<AdminUserPage>() }),
  getTeams: browserOperation({ operationId: "getTeams", serverAction: "administration", auth: "admin", input: getTeamsSchema, output: type<AdminTeamPage>() }),
  getBlockedEmails: browserOperation({ operationId: "getBlockedEmails", serverAction: "administration", auth: "admin", input: getBlockedEmailsSchema, output: type<AdminBlockedEmailPage>() }),
  revokeUserConnectedApp: browserOperation({ operationId: "revokeUserConnectedApp", serverAction: "administration", auth: "admin", input: revokeUserConnectedAppSchema, output: type<Awaited<ReturnType<UserCredentialAdministration["revokeUserConnectedApp"]>>>() }),
  removeUserFromTeam: browserOperation({ operationId: "removeUserFromTeam", serverAction: "administration", auth: "admin", input: removeUserFromTeamSchema, output: type<Awaited<ReturnType<UserCredentialAdministration["removeUserFromTeam"]>>>() }),
  banUser: browserOperation({ operationId: "banUser", serverAction: "administration", auth: "admin", input: banUserSchema, output: type<BanUserResult>() }),
  unbanUser: browserOperation({ operationId: "unbanUser", serverAction: "administration", auth: "admin", input: unbanUserSchema, output: type<UnbanUserResult>() }),
  setTeamName: browserOperation({ operationId: "setTeamName", serverAction: "administration", auth: "admin", input: setTeamNameSchema, output: type<{ id: string; name: string; slug: string }>() }),
  removeTeamMember: browserOperation({ operationId: "adminRemoveTeamMember", serverAction: "administration", auth: "admin", input: removeTeamMemberSchema, output: type<Awaited<ReturnType<UserCredentialAdministration["removeUserFromTeam"]>>>() }),
  createBlockedEmail: browserOperation({ operationId: "createBlockedEmail", serverAction: "administration", auth: "admin", input: createBlockedEmailSchema, output: type<AdminBlockedEmail>() }),
  countMatchingUsers: browserOperation({ operationId: "countMatchingUsers", serverAction: "administration", auth: "admin", input: countMatchingUsersSchema, output: type<{ count: number }>() }),
  getOAuthApps: browserOperation({ operationId: "getOAuthApps", serverAction: "administration", auth: "admin", input: listOAuthAppsSchema, output: type<OAuthAppBrowserPage>() }),
  setOAuthAppVerified: browserOperation({ operationId: "setOAuthAppVerified", serverAction: "administration", auth: "admin", input: setOAuthAppVerifiedSchema, output: type<{ clientId: string }>() }),
  deleteOAuthApp: browserOperation({ operationId: "deleteOAuthApp", serverAction: "administration", auth: "admin", input: oauthAppClientIdSchema, output: type<{ clientId: string }>() }),
  createAdminApiKey: browserOperation({ operationId: "createAdminApiKey", serverAction: "administration", auth: "admin", input: createAdminApiKeySchema, output: type<CreatedApiKey>() }),
  revokeAdminApiKey: browserOperation({ operationId: "revokeAdminApiKey", serverAction: "administration", auth: "admin", input: revokeAdminApiKeySchema, output: type<{ keyId: string }>() }),
  revokeAdminOAuthGrant: browserOperation({ operationId: "revokeAdminOAuthGrant", serverAction: "administration", auth: "admin", input: revokeOAuthGrantSchema, output: type<{ grantId: string }>() }),
  revokeCustomerApiKey: browserOperation({ operationId: "revokeCustomerApiKey", serverAction: "administration", auth: "admin", input: revokeCustomerApiKeySchema, output: type<Awaited<ReturnType<AdminApiKeyAdministration["revokeCustomerApiKey"]>>>() }),
  runSystem: browserOperation({ operationId: "runSystem", serverAction: "administration", auth: "admin", input: systemActionSchema, output: type<{ success: boolean; partial: boolean; message: string }>() }),
  updateFeatureOverride: browserOperation({ operationId: "updateFeatureOverride", serverAction: "administration", auth: "admin", input: featureOverrideSchema, output: type<FeatureOverride>() }),
};
