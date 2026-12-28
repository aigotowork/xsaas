import { expect, test } from "vitest";
import type { CookieSession } from "@xsaas/saas-server/contracts/types.ts";
import { adminSessionBoundary } from "./session-boundary";

function session(): CookieSession {
  const now = new Date("2026-01-01T00:00:00.000Z");
  return {
    kind: "cookie", id: "session", userId: "admin", createdAt: now.getTime(), expiresAt: now.getTime() + 60_000,
    user: { id: "admin", firstName: "First", lastName: "Last", email: "admin@example.test", role: "admin", emailVerified: true,
      emailVerifiedAt: now, avatar: null, preferredLocale: null, bannedAt: null, createdAt: now, updatedAt: now },
    selectedTeam: "team-one", teams: [{ id: "team-one", kind: "shared", name: "Team", slug: "team",
      role: { id: "role-one", name: "Role", isSystemRole: false }, permissions: ["read", "write"], planId: null, subscriptionStatus: null }],
  };
}

test("account, session, workspace and authorization changes discard the previous data boundary", () => {
  const current = session();
  const baseline = adminSessionBoundary(current);
  expect(adminSessionBoundary(null)).not.toBe(baseline);
  const changes: CookieSession[] = [
    { ...current, id: "new-session" },
    { ...current, user: { ...current.user, id: "other-user" } },
    { ...current, user: { ...current.user, role: "user" } },
    { ...current, user: { ...current.user, emailVerified: false } },
    { ...current, selectedTeam: "team-two" },
    { ...current, teams: [] },
    { ...current, teams: current.teams?.map((team) => ({ ...team, permissions: ["read"] })) },
    { ...current, teams: current.teams?.map((team) => ({ ...team, role: { ...team.role, id: "new-role" } })) },
    { ...current, teams: current.teams?.map((team) => ({ ...team, role: { ...team.role, isSystemRole: true } })) },
  ];
  for (const changed of changes) {
    expect(adminSessionBoundary(changed)).not.toBe(baseline);
  }
});

test("cosmetic profile, team and role updates preserve unsaved forms", () => {
  const current = session();
  const changed = { ...current, expiresAt: current.expiresAt + 60_000, user: { ...current.user, firstName: "Renamed", avatar: "updated" },
    teams: current.teams?.map((team) => ({ ...team, name: "Renamed team", role: { ...team.role, name: "Renamed role" }, permissions: [...team.permissions].reverse() })) };
  expect(adminSessionBoundary(changed)).toBe(adminSessionBoundary(current));
});

test("team ordering does not affect a session boundary", () => {
  const current = session();
  const team = current.teams?.[0];
  if (!team) {
    throw new Error("Fixture requires a team");
  }
  current.teams = [team, { ...team, id: "team-two" }];
  expect(adminSessionBoundary({ ...current, teams: [...current.teams].reverse() })).toBe(adminSessionBoundary(current));
});
