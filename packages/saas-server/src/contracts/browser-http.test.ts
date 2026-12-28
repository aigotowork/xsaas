import { expect, test } from "vitest";
import { isBrowserHttpOperation, projectBrowserHttpPolicy } from "./browser-http";
import type { PublicOperationPolicy } from "./public-operation";
import type { AdminOperationPolicy } from "./admin-operation";
import { teamContract } from "./public/teams";
import { memberContract } from "./public/members";
import { invitationContract } from "./public/invitations";
import { browserOperation } from "./browser-operation.ts";
import { publicOperation } from "./public-operation.ts";
import { adminOperation } from "./admin-operation.ts";
import { z } from "./validation.ts";

test("cookie projection keeps verified admission and rate policy without changing bearer authority", () => {
  const machine: PublicOperationPolicy = { auth: "bearer", audience: "team", scope: "billing:read", serverAction: false, sessionAuth: "verified", rateLimit: "BILLING", rateLimitKey: "user" };
  const before = structuredClone(machine);
  expect(projectBrowserHttpPolicy(machine)).toMatchObject({
    auth: "verified", rateLimit: "BILLING", rateLimitKey: "user",
    http: { rejectAuthorization: true, sameOrigin: "required", cacheControl: "private, no-store", bodyType: "rpc" },
  });
  expect(machine).toEqual(before);
  expect(projectBrowserHttpPolicy(machine)).not.toHaveProperty("scope");
});

test("an Action cannot implicitly grant cookie access to a bearer-only contract", () => {
  const policy: PublicOperationPolicy = { auth: "bearer", audience: "account", scope: "teams:read", serverAction: "teams" };
  expect(() => projectBrowserHttpPolicy(policy)).toThrow("explicit sessionAuth");
});

test("machine-only procedures remain absent and native admin reads retain live-admin admission", () => {
  const mutation: AdminOperationPolicy = { auth: "admin", scope: "admin:write", serverAction: false };
  expect(isBrowserHttpOperation(mutation)).toBe(false);
  expect(() => projectBrowserHttpPolicy(mutation)).toThrow("explicit browser admission");
  const read = { ...mutation, scope: "admin:read", browserHttp: true } satisfies AdminOperationPolicy;
  expect(isBrowserHttpOperation(read)).toBe(true);
  expect(projectBrowserHttpPolicy(read).auth).toBe("admin");
});

test("private capability gates remain part of the cookie projection", () => {
  expect(projectBrowserHttpPolicy({ auth: "admin", serverAction: "cms", capability: "cms" })).toMatchObject({ auth: "admin", capability: "cms" });
});

test("native constructors keep wrapper selection separate from transport admission and framework Actions", () => {
  const schema = z.object({});
  const common = { operationId: "readProjection", serverAction: "projection", browserAction: false, input: schema, output: schema } as const;
  const procedures = [
    browserOperation({ ...common, auth: "admin", capability: "cms" }),
    publicOperation({ ...common, scope: "teams:read", audience: "team", sessionAuth: "verified", method: "GET", path: "/projection" }),
    adminOperation({ ...common, scope: "admin:read", method: "GET", path: "/projection" }),
  ];
  for (const procedure of procedures) {
    expect(procedure["~orpc"].meta).toMatchObject({ serverAction: "projection", browserAction: false });
    expect(procedure["~orpc"].route).not.toHaveProperty("browserAction");
    expect(isBrowserHttpOperation(procedure["~orpc"].meta)).toBe(true);
  }
  expect(projectBrowserHttpPolicy(procedures[0]["~orpc"].meta)).toMatchObject({ auth: "admin", capability: "cms" });
  expect(projectBrowserHttpPolicy(procedures[1]["~orpc"].meta)).toMatchObject({ auth: "verified" });
  expect(isBrowserHttpOperation({ auth: "admin", scope: "admin:write", serverAction: false, browserAction: false })).toBe(false);
});

test.each([
  teamContract.listTeams, teamContract.getTeam, memberContract.listTeamMembers,
  invitationContract.listTeamInvitations, invitationContract.listTeamRoles,
])("workspace reads explicitly reuse cookie verification while preserving bearer scopes", (procedure) => {
  const policy = procedure["~orpc"].meta;
  expect(policy).toMatchObject({ auth: "bearer", sessionAuth: "verified", serverAction: false });
  expect(policy.scope).not.toBeNull();
  expect(projectBrowserHttpPolicy(policy)).toMatchObject({ auth: "verified" });
});
