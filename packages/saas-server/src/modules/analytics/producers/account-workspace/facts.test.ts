/** @aiPurpose Pin fact boundaries, replay identities and safe account/workspace parameter projection. */
import { describe, expect, it } from "vitest";
import { SYSTEM_ROLES_ENUM } from "@xsaas/saas-server/modules/teams/policy/team-roles.ts";
import { createAnalyticsEvent } from "../../catalog/events";
import { selectAccountWorkspaceAnalytics, type AccountWorkspaceFact } from "./facts";

const occurredAt = 1_790_000_000_000;

describe("account and workspace committed facts", () => {
  it.each(["password", "passkey", "google", "github", "oidc"] as const)("counts durable %s account creation independently of later enrollment/session/email", (method) => {
    const fact: AccountWorkspaceFact = { kind: "account_created", userId: "internal-user", method, occurredAt };
    const projection = selectAccountWorkspaceAnalytics(fact);
    expect(projection).toEqual({ sourceKey: "account:internal-user", occurredAt, source: "auth", event: { name: "sign_up", params: { method } } });
    // Reprojection of one durable account always targets the same outbox deduplication identity.
    expect(selectAccountWorkspaceAnalytics(fact)).toEqual(projection);
  });

  it("projects existing-account explicit OAuth authentication as login only", () => {
    expect(selectAccountWorkspaceAnalytics({ kind: "authenticated", attemptId: "attempt-one", method: "google", intent: "explicit_login", occurredAt })?.event)
      .toEqual({ name: "login", params: { method: "google" } });
  });

  it.each(["registration", "credential_enrollment", "session_refresh"] as const)("does not count %s as login", (intent) => {
    expect(selectAccountWorkspaceAnalytics({ kind: "authenticated", attemptId: "attempt-one", method: "passkey", intent, occurredAt })).toBeNull();
  });

  it("keeps distinct explicit logins distinct, with stable replay identity for each attempt", () => {
    const fact: AccountWorkspaceFact = { kind: "authenticated", attemptId: "first", method: "password", intent: "explicit_login", occurredAt };
    const first = selectAccountWorkspaceAnalytics(fact);
    expect(selectAccountWorkspaceAnalytics(fact)?.sourceKey).toBe(first?.sourceKey);
    expect(selectAccountWorkspaceAnalytics({ ...fact, attemptId: "second" })?.sourceKey).not.toBe(first?.sourceKey);
  });

  it.each([
    { previouslyVerified: false, nowVerified: true, emits: true },
    { previouslyVerified: true, nowVerified: true, emits: false },
    { previouslyVerified: false, nowVerified: false, emits: false },
    { previouslyVerified: true, nowVerified: false, emits: false },
  ])("emits only the first persisted verified state: $previouslyVerified → $nowVerified", ({ previouslyVerified, nowVerified, emits }) => {
    const projection = selectAccountWorkspaceAnalytics({ kind: "email_verification", userId: "internal-user", previouslyVerified, nowVerified, occurredAt });
    expect(Boolean(projection)).toBe(emits);
    if (projection) {
      expect(projection.event).toEqual({ name: "email_verified", params: {} });
      expect(projection.sourceKey).toBe("account:internal-user");
    }
  });

  it("deduplicates concurrent first-verification observations by account rather than verification token or time", () => {
    const fact: AccountWorkspaceFact = { kind: "email_verification", userId: "internal-user", previouslyVerified: false, nowVerified: true, occurredAt };
    expect(selectAccountWorkspaceAnalytics({ ...fact, occurredAt: occurredAt + 1 })?.sourceKey)
      .toBe(selectAccountWorkspaceAnalytics(fact)?.sourceKey);
  });

  it("excludes personal bootstrap while keeping explicit workspace creation", () => {
    expect(selectAccountWorkspaceAnalytics({ kind: "workspace_created", workspaceId: "internal-workspace", workspaceType: "personal", intent: "bootstrap", occurredAt })).toBeNull();
    expect(selectAccountWorkspaceAnalytics({ kind: "workspace_created", workspaceId: "internal-workspace", workspaceType: "shared", intent: "explicit_creation", occurredAt })?.event)
      .toEqual({ name: "workspace_created", params: { workspace_type: "shared" } });
  });

  it.each(["invitation_created", "invitation_accepted"] as const)("maps %s using the invitation identity for new and reactivated memberships", (kind) => {
    const fact: AccountWorkspaceFact = { kind, invitationId: "internal-invitation", workspaceType: "shared", roleId: SYSTEM_ROLES_ENUM.MEMBER, isSystemRole: true, occurredAt };
    expect(selectAccountWorkspaceAnalytics(fact)).toEqual({
      sourceKey: "invitation:internal-invitation", occurredAt, source: "workspace",
      event: { name: kind === "invitation_created" ? "invite_sent" : "invite_accepted", params: { workspace_type: "shared", member_role: "member" } },
    });
  });

  it.each([
    { roleId: "A private role name", isSystemRole: false },
    { roleId: SYSTEM_ROLES_ENUM.MEMBER, isSystemRole: false },
    { roleId: SYSTEM_ROLES_ENUM.GUEST, isSystemRole: true },
  ])("omits unapproved role buckets: $roleId / system $isSystemRole", (role) => {
    const projection = selectAccountWorkspaceAnalytics({ kind: "invitation_created", invitationId: "internal-invitation", workspaceType: "shared", ...role, occurredAt });
    expect(projection?.event.params).toEqual({ workspace_type: "shared" });
  });

  it("uses distinct event names with one invitation source key and keeps all identifiers outside approved parameters", () => {
    const fact = { invitationId: "internal-invitation", workspaceType: "shared", roleId: SYSTEM_ROLES_ENUM.MEMBER, isSystemRole: true, occurredAt } as const;
    const sent = selectAccountWorkspaceAnalytics({ ...fact, kind: "invitation_created" });
    const accepted = selectAccountWorkspaceAnalytics({ ...fact, kind: "invitation_accepted" });
    expect(sent?.sourceKey).toBe(accepted?.sourceKey);
    expect(sent?.event.name).not.toBe(accepted?.event.name);
    for (const projection of [sent, accepted]) {
      if (!projection) {
        throw new Error("Expected invitation projection");
      }
      expect(createAnalyticsEvent({ ...projection.event, source: projection.source, policy: { locales: [], items: [], pages: [], currencyMinorUnits: {} } })).toEqual(projection.event);
      expect(JSON.stringify(projection.event)).not.toContain("internal-invitation");
    }
  });
});
