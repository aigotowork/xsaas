/** @aiPurpose Compose current-request team collaboration and trusted administration with production adapters. */
import "server-only";
import { cache } from "react";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { createTeamRepo } from "@xsaas/saas-server/modules/teams/repository/index.ts";
import { createTeamAdministration, createTeamService, type TeamAdministration, type TeamService, type TeamServiceDependencies, type TeamEffects } from "@xsaas/saas-server/modules/teams/index.ts";
import { generateInvitationToken, hashInvitationToken } from "@xsaas/saas-server/modules/teams/tokens/index.ts";
import { isSharedWorkspaceCreationEnabled } from "@xsaas/saas-server/modules/workspaces/policy/index.ts";
import { createHexId, createRandomId } from "@xsaas/saas-server/runtime/utils/random-token.ts";
import { getActiveTeamMembership } from "@xsaas/saas-server/composition/teams/membership.ts";
import { requireTeamPermission } from "@xsaas/saas-server/composition/teams/authority.ts";
import { requireVerifiedEmail } from "@xsaas/saas-server/composition/identity/current-session.ts";
import { isTeamInAudience } from "@xsaas/saas-server/runtime/operation/principal.ts";
import { createApplicationRegistrationPolicy } from "../identity/registration";
import { clientDashboardTeamsMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { DEFAULT_LOCALE, isEnabledLocale, type Locale } from "@xsaas/app/config/i18n/config.ts";
import { syncStripeCustomerName } from "@xsaas/saas-server/composition/billing/subscriptions.ts";
import { createApplicationSchedulerService } from "../scheduler/index";
import { createApplicationAnalytics } from "../analytics/index";
import { createApplicationSessionLifecycle } from "../identity/session-lifecycle";
import type { TeamOperationContext, WorkspaceOperationContext } from "@xsaas/saas-server/modules/teams/index.ts";
import type { OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";
import { createApplicationTeamSelection } from "./selection";

/** @aiPurpose Group the request team service with a lazily resolved trusted attribution reader. @aiUsage Construct after operation admission; handlers pass no client actor identity and select no runtime implementation. */
export function createApplicationTeamOperationContext({ operation }: { operation: Pick<OperationContext, "getAnalyticsAttribution" | "getLocale"> }): TeamOperationContext {
  return {
    teams: createApplicationTeamService({ readLocale: operation.getLocale }),
    getTeamAnalyticsAttribution: createApplicationTeamAttributionReader({ operation }),
  };
}

/** @aiPurpose Supply team operations and selection as one browser capability group. @aiUsage Construct after admission; this creates one TeamService and no eager membership/session/provider calls. */
export function createApplicationWorkspaceOperationContext({ operation }: { operation: Pick<OperationContext, "getAnalyticsAttribution" | "getLocale"> }): WorkspaceOperationContext {
  return { ...createApplicationTeamOperationContext({ operation }), teamSelection: createApplicationTeamSelection() };
}

/** @aiPurpose Resolve trusted attribution without constructing an unused team service. @aiUsage Reuse this required callback for billing/catalog transport consumers; identity is resolved only on invocation. */
export function createApplicationTeamAttributionReader({ operation }: { operation: Pick<OperationContext, "getAnalyticsAttribution"> }): TeamOperationContext["getTeamAnalyticsAttribution"] {
  return async () => {
    const session = await requireVerifiedEmail();
    return operation.getAnalyticsAttribution({ userId: session.userId });
  };
}

/** @aiPurpose Assemble one request-scoped team graph and retain RSC read deduplication. @aiUsage Only the graph and read methods are cached; every mutation invokes policy and I/O anew. */
export function createApplicationTeamService({ readLocale = readActorLocale }: { readLocale?: () => Promise<Locale> } = {}): TeamService {
  return readTeamService(readLocale);
}

// The invocation's locale reader is stable; a newly wrapped options object defeats render reuse.
const readTeamService = cache(function readTeamService(readLocale: () => Promise<Locale>): TeamService {
  const service = createTeamService(createDependencies({ readLocale }));
  return { ...service,
    getUserTeams: cache(service.getUserTeams),
    getTeamBySlug: cache(service.getTeamBySlug),
    getTeamMemberManagementData: cache(service.getTeamMemberManagementData),
  };
});

/** @aiPurpose Supply trusted tenant administration to guarded staff entrypoints. @aiUsage Authorize the caller before invoking any returned operation. */
export function createApplicationTeamAdministration(): TeamAdministration {
  return createTeamAdministration({ repo: createTeamRepo({ db: getDB() }), effects: createEffects() });
}

function createDependencies({ readLocale }: { readLocale: () => Promise<Locale> }): TeamServiceDependencies {
  return {
    repo: createTeamRepo({ db: getDB() }),
    access: { requireVerifiedEmail,
      requireTeamPermission: ({ teamId, permission }) => requireTeamPermission(teamId, permission),
      getActiveTeamMembership, isTeamInAudience },
    effects: createEffects(),
    invitations: {
      async getSeats({ workspaceId, team }) {
        const { createApplicationBillingService } = await import("../billing/index");
        return (await createApplicationBillingService().workspaceLimits.getWorkspaceLimits({ workspaceId, legacyTeam: team })).seats;
      },
      isEmailBlocked: (email) => createApplicationRegistrationPolicy().isEmailBlocked(email),
      assertEmailNotBlocked: (input) => createApplicationRegistrationPolicy().assertEmailNotBlocked(input),
      async getInvitationCopy() {
        const locale = await readLocale();
        const t = await getMessages({ locale, module: clientDashboardTeamsMessages });
        return { locale, teamFallbackName: t.teamFallbackName(), teamOwnerFallback: t.teamOwnerFallback() };
      },
      async sendInvitation(input) {
        const { createApplicationEmailService } = await import("../communications/email");
        return createApplicationEmailService().transactional.sendTeamInvitationEmail(input);
      },
    },
    sharedCreationEnabled: isSharedWorkspaceCreationEnabled,
    now: () => new Date(), randomId: createRandomId, randomHex: createHexId,
    generateInvitationToken, hashInvitationToken,
  };
}
async function readActorLocale(): Promise<Locale> {
  const locale = (await requireVerifiedEmail()).user.preferredLocale;
  return isEnabledLocale(locale) ? locale : DEFAULT_LOCALE;
}
function createEffects(): TeamEffects {
  const sessions = createApplicationSessionLifecycle();
  return { updateAllSessionsOfUser: sessions.updateAllSessionsOfUser,
    enqueueTeamSessionsRefresh: (teamId) => createApplicationSchedulerService().enqueueTeamSessionsRefresh(teamId),
    syncStripeCustomerName, recordAccountWorkspaceFact: (input) => createApplicationAnalytics().accountWorkspace.recordFact(input) };
}
