/** @aiPurpose Select account and collaboration analytics from authoritative committed facts. */
import { SYSTEM_ROLES_ENUM } from "@xsaas/saas-server/modules/teams/policy/team-roles.ts";
import type { AnalyticsEvent, AnalyticsSourceSurface, AnalyticsValue } from "../../contracts";

export interface AccountWorkspaceAttribution {
  contextId: string | null;
  sourceSurface: AnalyticsSourceSurface;
}

interface FactTime {
  occurredAt: number;
}

interface InvitationFact extends FactTime {
  kind: "invitation_created" | "invitation_accepted";
  invitationId: string;
  workspaceType: AnalyticsValue<"workspace_type">;
  roleId: string;
  isSystemRole: boolean;
}

export type AccountWorkspaceFact =
  | (FactTime & { kind: "account_created"; userId: string; method: AnalyticsValue<"method"> })
  | (FactTime & { kind: "authenticated"; attemptId: string; method: AnalyticsValue<"method">; intent: "explicit_login" | "registration" | "credential_enrollment" | "session_refresh" })
  | (FactTime & { kind: "email_verification"; userId: string; previouslyVerified: boolean; nowVerified: boolean })
  | (FactTime & { kind: "workspace_created"; workspaceId: string; workspaceType: AnalyticsValue<"workspace_type">; intent: "explicit_creation" | "bootstrap" })
  | InvitationFact;

interface AccountWorkspaceProjection {
  sourceKey: string;
  occurredAt: number;
  source: "auth" | "workspace";
  event: AnalyticsEvent<"sign_up" | "login" | "email_verified" | "workspace_created" | "invite_sent" | "invite_accepted">;
}

/** @aiPurpose Exclude hydration, enrollment and verification replay. @aiUsage Call only after the domain write or explicit authentication succeeds. */
export function selectAccountWorkspaceAnalytics(fact: AccountWorkspaceFact): AccountWorkspaceProjection | null {
  const occurredAt = fact.occurredAt;
  switch (fact.kind) {
    case "account_created":
      return { sourceKey: `account:${fact.userId}`, occurredAt, source: "auth", event: { name: "sign_up", params: { method: fact.method } } };
    case "authenticated":
      if (fact.intent !== "explicit_login") {
        return null;
      }
      return { sourceKey: `authentication:${fact.attemptId}`, occurredAt, source: "auth", event: { name: "login", params: { method: fact.method } } };
    case "email_verification":
      if (fact.previouslyVerified || !fact.nowVerified) {
        return null;
      }
      return { sourceKey: `account:${fact.userId}`, occurredAt, source: "auth", event: { name: "email_verified", params: {} } };
    case "workspace_created":
      if (fact.intent !== "explicit_creation") {
        return null;
      }
      return { sourceKey: `workspace:${fact.workspaceId}`, occurredAt, source: "workspace", event: { name: "workspace_created", params: { workspace_type: fact.workspaceType } } };
    case "invitation_created":
    case "invitation_accepted": {
      // Custom role names and guest roles have no approved analytics bucket.
      const memberRole = fact.isSystemRole && fact.roleId === SYSTEM_ROLES_ENUM.MEMBER ? "member" : undefined;
      return {
        sourceKey: `invitation:${fact.invitationId}`,
        occurredAt,
        source: "workspace",
        event: {
          name: fact.kind === "invitation_created" ? "invite_sent" : "invite_accepted",
          params: { workspace_type: fact.workspaceType, ...(memberRole ? { member_role: memberRole } : {}) },
        },
      };
    }
  }
}
