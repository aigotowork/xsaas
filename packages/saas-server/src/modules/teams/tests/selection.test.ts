/** @aiPurpose Verify real-cookie selection, live membership and exact native session identity through required ports. */
import { afterEach, expect, test, vi } from "vitest";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { createTeamSelection } from "../selection";
import type { TeamSelectionDependencies } from "../contracts";
import { fixture } from "./fixture";
vi.mock("server-only", () => ({}));

function selectionFixture(): TeamSelectionDependencies {
  return {
    access: { requireCookieSession: vi.fn(async () => ({ id: "real-session", userId: "real-user" })),
      getActiveTeamMembership: fixture().access.getActiveTeamMembership },
    sessions: { updateSessionSelectedTeam: vi.fn(async ({ selectedTeam }) => ({ selectedTeam })) },
  };
}
afterEach(() => {
  vi.restoreAllMocks();
});

test("uses guarded session identity and a live membership before selection", async () => {
  const deps = selectionFixture();
  const result = await createTeamSelection(deps).updateSelectedTeam({ selectedTeam: "team_1" });
  expect(deps.access.getActiveTeamMembership).toHaveBeenCalledWith({ teamId: "team_1", userId: "real-user" });
  expect(deps.sessions.updateSessionSelectedTeam).toHaveBeenCalledWith({ sessionId: "real-session", userId: "real-user", selectedTeam: "team_1" });
  expect(result).toEqual({ success: true, selectedTeam: "team_1" });
});

test("clearing selection needs a cookie but no membership lookup", async () => {
  const deps = selectionFixture();
  await expect(createTeamSelection(deps).updateSelectedTeam({})).resolves.toEqual({ success: true, selectedTeam: undefined });
  expect(deps.access.requireCookieSession).toHaveBeenCalledOnce();
  expect(deps.access.getActiveTeamMembership).not.toHaveBeenCalled();
});

test("cookie refusal stops membership and lifecycle calls", async () => {
  const deps = selectionFixture();
  const refusal = new ActionError("NOT_AUTHORIZED", { key: "Client.Errors.notAuthenticated" });
  deps.access.requireCookieSession = vi.fn(async () => { throw refusal; });
  vi.spyOn(console, "error").mockImplementation(() => {});
  await expect(createTeamSelection(deps).updateSelectedTeam({ selectedTeam: "team_1" })).rejects.toBe(refusal);
  expect(deps.access.getActiveTeamMembership).not.toHaveBeenCalled();
  expect(deps.sessions.updateSessionSelectedTeam).not.toHaveBeenCalled();
});

test("a missing live membership cannot update the selected workspace", async () => {
  const deps = selectionFixture();
  deps.access.getActiveTeamMembership = vi.fn(async () => null);
  vi.spyOn(console, "error").mockImplementation(() => {});
  await expect(createTeamSelection(deps).updateSelectedTeam({ selectedTeam: "team_1" })).rejects.toMatchObject({
    code: "FORBIDDEN", messageKey: "Client.Dashboard.Teams.errorTeamNotFoundOrNotMember",
  });
  expect(deps.sessions.updateSessionSelectedTeam).not.toHaveBeenCalled();
});

test("expiry or revocation during selection remains a failed lifecycle write", async () => {
  const deps = selectionFixture();
  deps.sessions.updateSessionSelectedTeam = vi.fn(async () => null);
  vi.spyOn(console, "error").mockImplementation(() => {});
  await expect(createTeamSelection(deps).updateSelectedTeam({ selectedTeam: "team_1" })).rejects.toMatchObject({
    code: "INTERNAL_SERVER_ERROR", messageKey: "Client.Dashboard.Teams.errorUpdateSelectedTeam",
  });
});
