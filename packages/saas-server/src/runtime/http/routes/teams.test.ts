/** @aiPurpose Verify native team-router substitution without any global business implementation. */
import { call } from "@orpc/server";
import { expect, test, vi } from "vitest";
import { teamRouter } from "./teams";
import { createTeamService, type TeamSummary, type TeamService, type TeamOperationContext } from "@xsaas/saas-server/modules/teams/index.ts";
import type { OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import { fixture } from "@xsaas/saas-server/modules/teams/tests/fixture.ts";
vi.mock("server-only", () => ({}));

test("separate router contexts use their supplied team capability", async () => {
  const summary: TeamSummary = { id: "tenant", kind: "shared", name: "Tenant", slug: "tenant", description: null,
    avatarUrl: null, role: { id: "role", name: "role" } };
  const first: TeamService = {
    ...createTeamService(fixture()),
    getUserTeams: vi.fn(async () => [summary]), createTeam: vi.fn(async () => summary),
    getTeamForCaller: vi.fn(async () => summary), renameTeam: vi.fn(async () => summary),
  };
  const second = { ...first, getUserTeams: vi.fn(async () => []) };
  const operation: OperationContext = {
    authorize: vi.fn(async () => null), getLocale: async () => DEFAULT_LOCALE,
    getAnalyticsAttribution: async () => ({ sourceSurface: "web", contextId: null }),
  };
  const getTeamAnalyticsAttribution: TeamOperationContext["getTeamAnalyticsAttribution"] = async () => ({ sourceSurface: "web", contextId: null });
  expect(await call(teamRouter.listTeams, {}, { context: { operation, teams: first, getTeamAnalyticsAttribution } })).toEqual([summary]);
  expect(await call(teamRouter.listTeams, {}, { context: { operation, teams: second, getTeamAnalyticsAttribution } })).toEqual([]);
  expect(first.getUserTeams).toHaveBeenCalledTimes(1);
  expect(second.getUserTeams).toHaveBeenCalledTimes(1);
  expect(operation.authorize).toHaveBeenCalledTimes(2);
});
