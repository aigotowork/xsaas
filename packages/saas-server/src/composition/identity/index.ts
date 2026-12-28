/** @aiPurpose Compose account, registration, API Key and staff identity capabilities per request/task. */
import "server-only";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { getRuntimeFeatures } from "@xsaas/app/config/features/runtime.ts";
import { TEAM_PERMISSIONS } from "@xsaas/saas-server/modules/teams/policy/team-roles.ts";
import { createAccountService, type AccountService, createAccountRecovery, type AccountRecovery } from "@xsaas/saas-server/modules/account/index.ts";
import { createBlockedEmailRepo, createAccountBanRepo, createAdminApiKeyRepo, createUserCredentialRepo } from "@xsaas/saas-server/modules/account/repository/index.ts";
import { createAccountProfileRepo, createAccountSessionRepo } from "@xsaas/saas-server/modules/account/repository/profile/index.ts";
import { createUserAdministrationRepo } from "@xsaas/saas-server/modules/account/repository/users/index.ts";
import { createApiKeyService, createApiKeyMaintenance, createApiKeyFeaturePolicy, type ApiKeyService, type ApiKeyMaintenance } from "@xsaas/saas-server/modules/api-keys/index.ts";
import { createApiKeyRepo, createApiKeyDeletionRepo } from "@xsaas/saas-server/modules/api-keys/repository/index.ts";
import { createUserAdministration, createBlockedEmailAdministration, createAccountBanAdministration, createAdminApiKeyAdministration, createUserCredentialAdministration, type UserAdministration, type BlockedEmailAdministration, type AccountBanAdministration, type AdminApiKeyAdministration, type UserCredentialAdministration } from "@xsaas/saas-server/modules/account/administration/index.ts";

import { getBearerPrincipal } from "@xsaas/saas-server/runtime/operation/principal.ts";
import { assertAccountAudience } from "@xsaas/saas-server/runtime/operation/audience-guards.ts";
import { getCurrentSession, requireVerifiedEmail, requireAdmin } from "@xsaas/saas-server/composition/identity/current-session.ts";
import { isTurnstileEnabled } from "@xsaas/app/config/flags.ts";
import { validateTurnstileToken } from "@xsaas/saas-cloudflare/runtime/validate-captcha.ts";
import { deleteApiKeyCache } from "@xsaas/saas-cloudflare/runtime/kv-api-key.ts";
import { generateApiKey } from "@xsaas/saas-server/modules/api-keys/format.ts";
import { createRandomId } from "@xsaas/saas-server/runtime/utils/random-token.ts";
import { requireTeamPermission } from "@xsaas/saas-server/composition/teams/authority.ts";
import { runInBackground } from "@xsaas/saas-server/runtime/utils/async/run-in-background.ts";
import { requireApplicationLiveBrowserAdmin } from "./admin-identity";
import { createApplicationTeamAdministration } from "../teams/index";
import { createApplicationTeamBillingAdministration } from "../teams/billing";
import { createApplicationSessionLifecycle } from "./session-lifecycle";
import { createApplicationAuth } from "./auth";

export { createApplicationRegistrationPolicy } from "./registration";
export { requireApplicationLiveBrowserAdmin } from "./admin-identity";

/** @aiPurpose Assemble the personal account capability. @aiUsage Call within the current request; reads and effects retain their existing platform boundaries. */
export function createApplicationAccountService(): AccountService {
  const db = getDB();
  const lifecycle = createApplicationSessionLifecycle();
  return createAccountService({
    access: { getCurrentSession, requireVerifiedEmail },
    profiles: createAccountProfileRepo({ db }),
    sessions: createAccountSessionRepo({ db }),
    now: () => new Date(),
    effects: {
      invalidateAuthor: async (input) => (await import("../cms/authors")).createApplicationCmsAuthorService().invalidateCmsAuthorAfterUserWrite(input),
      refreshSessions: ({ userId }) => lifecycle.updateAllSessionsOfUser(userId),
      runInBackground,
    },
  });
}

/** @aiPurpose Assemble recovery against the current native Better Auth authority. */
export function createApplicationAccountRecovery(): AccountRecovery {
  return createAccountRecovery({
    auth: createApplicationAuth().api,
    captcha: { isEnabled: isTurnstileEnabled, validate: validateTurnstileToken },
  });
}
/** @aiPurpose Assemble trusted key cleanup. @aiUsage Audit time defaults to the wall clock; onlyDeadAt carries the original retention cutoff independently. */
export function createApplicationApiKeyMaintenance({ now = () => new Date() }: { now?: () => Date } = {}): ApiKeyMaintenance {
  return createApiKeyMaintenance({ repo: createApiKeyDeletionRepo({ db: getDB() }), now, deleteCache: deleteApiKeyCache });
}
/** @aiPurpose Assemble owner key operations. @aiUsage Every operation resolves current identity; never retain the service globally. */
export function createApplicationApiKeyService(): ApiKeyService {
  const now = () => new Date();
  return createApiKeyService({
    repo: createApiKeyRepo({ db: getDB() }),
    access: { requireVerifiedEmail, getBearerPrincipal, assertAccountAudience,
      requireTeamPermission: (teamId) => requireTeamPermission(teamId, TEAM_PERMISSIONS.MANAGE_API_KEYS) },
    feature: createApiKeyFeaturePolicy({ readEnabled: async () => (await getRuntimeFeatures()).apiKeys.enabled }),
    maintenance: createApplicationApiKeyMaintenance({ now }),
    now, createId: createRandomId, generate: generateApiKey, deleteCache: deleteApiKeyCache,
  });
}
/** @aiPurpose Assemble trusted role changes and staff account reads. @aiUsage Browser/API guards authorize the caller before invoking the capability. */
export function createApplicationUserAdministration(): UserAdministration {
  return createUserAdministration({ repo: createUserAdministrationRepo({ db: getDB() }), effects: {
    revokeInternalApiKeysForUser: (input) => createApplicationAdminApiKeyAdministration().revokeInternalApiKeysForUser(input),
    revokeInternalOAuthGrantsForUser: async (input) => (await import("./oauth")).createApplicationOAuthService().revokeInternalOAuthGrantsForUser(input),
    refreshSessions: ({ userId }) => createApplicationSessionLifecycle().updateAllSessionsOfUser(userId),
  } });
}
/** @aiPurpose Assemble trusted blocklist administration. @aiUsage Adding a pattern never revokes existing access. */
export function createApplicationBlockedEmailAdministration(): BlockedEmailAdministration {
  return createBlockedEmailAdministration({ repo: createBlockedEmailRepo({ db: getDB() }) });
}
/** @aiPurpose Assemble durable-first ban enforcement. @aiUsage OAuth, mail and scheduler stay lazy until their effects are used. */
export function createApplicationAccountBanAdministration(): AccountBanAdministration {
  return createAccountBanAdministration({
    repo: createAccountBanRepo({ db: getDB() }), keys: createApplicationApiKeyMaintenance(),
    oauth: {
      listConnectedAppsForUser: async (input) => (await import("./oauth")).createApplicationOAuthService().listConnectedAppsForUser(input),
      revokeAllOAuthGrantsForUser: async (input) => (await import("./oauth")).createApplicationOAuthService().revokeAllOAuthGrantsForUser(input),
    },
    billing: { ...createApplicationTeamBillingAdministration(),
      enqueueBillingCancelSubscription: async (input) => (await import("../scheduler/index")).createApplicationSchedulerService().enqueueBillingCancelSubscription(input) },
    sessions: {
      deleteAll: ({ userId }) => createApplicationSessionLifecycle().deleteAllSessionsOfUser(userId),
      refresh: ({ userId }) => createApplicationSessionLifecycle().updateAllSessionsOfUser(userId),
      purgePrincipalCaches: ({ userId }) => createApplicationSessionLifecycle().updateAllSessionsOfUser(userId),
    },
    mailer: {
      sendBanNoticeEmail: async (input) => (await import("../communications/email")).createApplicationEmailService().transactional.sendBanNoticeEmail(input),
      sendUnbanNoticeEmail: async (input) => (await import("../communications/email")).createApplicationEmailService().transactional.sendUnbanNoticeEmail(input),
    },
    now: () => new Date(),
  });
}
/** @aiPurpose Assemble browser-only internal issuance and customer key recovery. @aiUsage Live browser authority is resolved for every browser operation. */
export function createApplicationAdminApiKeyAdministration(): AdminApiKeyAdministration {
  const now = () => new Date();
  return createAdminApiKeyAdministration({
    repo: createAdminApiKeyRepo({ db: getDB(), now }), keys: createApplicationApiKeyService(),
    maintenance: createApplicationApiKeyMaintenance({ now }), access: accountAdministrationAccess(),
    readFeature: async () => (await getRuntimeFeatures()).apiKeys.enabled, now,
  });
}
/** @aiPurpose Assemble one account credential overview. @aiUsage OAuth is listed once per call; TeamAdministration owns membership and role rules. */
export function createApplicationUserCredentialAdministration(): UserCredentialAdministration {
  const teams = createApplicationTeamAdministration();
  return createUserCredentialAdministration({
    repo: createUserCredentialRepo({ db: getDB(), now: () => new Date() }), teams,
    oauth: {
      listConnectedAppsForUser: async (input) => (await import("./oauth")).createApplicationOAuthService().listConnectedAppsForUser(input),
      revokeConnectedAppForUser: async (input) => (await import("./oauth")).createApplicationOAuthService().revokeConnectedAppForUser(input),
    },
    customerKeys: createApplicationAdminApiKeyAdministration(), access: accountAdministrationAccess(),
  });
}
function accountAdministrationAccess() {
  return { requireAdmin, requireLiveBrowserAdmin: requireApplicationLiveBrowserAdmin };
}
