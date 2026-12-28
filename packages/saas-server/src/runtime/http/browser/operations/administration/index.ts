/** @aiPurpose Compose the administration browser bindings once for generated Actions. */
import "server-only";
import { implement } from "@orpc/server";
import { administrationContract } from "@xsaas/saas-server/contracts/browser/administration.ts";
import type { OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";
import type { UserAdministration, AccountBanAdministration, BlockedEmailAdministration, UserCredentialAdministration, AdminApiKeyAdministration } from "@xsaas/saas-server/modules/account/administration/index.ts";
import type { AdminTeamReader } from "@xsaas/saas-server/modules/administration/teams/index.ts";
import type { TeamAdministration } from "@xsaas/saas-server/modules/teams/index.ts";
import type { OAuthAppAdministration } from "@xsaas/saas-server/modules/oauth/index.ts";
import type { AdminOAuthGrants } from "@xsaas/saas-server/modules/administration/admin-oauth-grants/index.ts";
import type { AdminSystemActions } from "@xsaas/saas-server/modules/administration/system-actions/index.ts";
import type { FeatureOverride, UpdateFeatureOverrideInput } from "@xsaas/saas-server/contracts/configuration.ts";
import { administrationUsersRouter } from "./queries/users";
import { administrationTeamsListRouter } from "./queries/teams-list";
import { administrationBlocklistListRouter } from "./queries/blocklist-list";
import { administrationUserCredentialsRouter } from "./credentials/users";
import { administrationUserBanRouter } from "./user-ban";
import { administrationTeamsRouter } from "./teams";
import { administrationBlocklistRouter } from "./blocklist";
import { administrationOauthAppsRouter } from "./oauth-apps";
import { administrationCredentialsRouter } from "./credentials/admin";
import { administrationCustomerCredentialsRouter } from "./credentials/customer";
import { administrationSystemRouter } from "./system";
import { administrationConfigurationRouter } from "./configuration";

/** @aiPurpose Expose the selected domain's bound procedures. @aiUsage Register against administrationContract; do not add it to an HTTP contract root. */
export const administrationRouter = implement(administrationContract).$context<AdministrationContext>().router({
  ...administrationUsersRouter,
  ...administrationTeamsListRouter,
  ...administrationBlocklistListRouter,
  ...administrationUserCredentialsRouter,
  ...administrationUserBanRouter,
  ...administrationTeamsRouter,
  ...administrationBlocklistRouter,
  ...administrationOauthAppsRouter,
  ...administrationCredentialsRouter,
  ...administrationCustomerCredentialsRouter,
  ...administrationSystemRouter,
  ...administrationConfigurationRouter,
});

interface AdministrationContext {
  operation: OperationContext;
  users: UserAdministration;
  bans: AccountBanAdministration;
  blocklist: BlockedEmailAdministration;
  userCredentials: UserCredentialAdministration;
  adminKeys: AdminApiKeyAdministration;
  teamReads: AdminTeamReader;
  teams: TeamAdministration;
  oauthApps: OAuthAppAdministration;
  adminOAuthGrants: AdminOAuthGrants;
  systemActions: AdminSystemActions;
  actorId: string;
  updateFeatureOverride: (input: UpdateFeatureOverrideInput) => Promise<FeatureOverride>;
}
