import { describe, expect, test } from "vitest";

import { API_SCOPES, API_SCOPE_NAMES, TEAM_KEY_SCOPES, apiScopeAction, apiScopeResource } from "@xsaas/saas-server/runtime/operation/scopes.ts";
import { projectApiScopeResources, summarizeApiScopes } from "@xsaas/saas-server/runtime/operation/scope-summary.ts";

describe("projectApiScopeResources", () => {
  test("projects every public scope once in catalog order without adding unsupported actions", () => {
    const resources = projectApiScopeResources();

    expect(resources.map(({ id }) => id)).toEqual([...new Set(API_SCOPE_NAMES.map(apiScopeResource))]);
    expect(resources.flatMap(({ actions }) => actions.map(({ scope }) => scope))).toEqual(API_SCOPE_NAMES);
    for (const { id, actions } of resources) {
      expect(actions).toEqual(API_SCOPE_NAMES.filter((scope) => apiScopeResource(scope) === id).map((scope) => ({
        scope,
        action: apiScopeAction(scope),
        audiences: API_SCOPES[scope].accountOnly ? ["account"] : ["account", "team"],
      })));
    }
  });

  test("team projection uses the same audience narrowing as service grants", () => {
    const resources = projectApiScopeResources({ teamId: "team_1" });

    expect(resources.flatMap(({ actions }) => actions.map(({ scope }) => scope))).toEqual(TEAM_KEY_SCOPES);
    expect(resources.every(({ actions }) => actions.every(({ audiences }) => audiences.includes("team")))).toBe(true);
  });

  test("credential management is sensitive and a write-only resource gains no read action", () => {
    const resources = projectApiScopeResources();

    expect(resources.find(({ id }) => id === "api-keys")?.sensitive).toBe(true);
    expect(resources.find(({ id }) => id === "invites")?.actions.map(({ action }) => action)).toEqual(["write"]);
    expect(resources.flatMap(({ actions }) => actions).every(({ scope }) => !scope.startsWith("admin:"))).toBe(true);
  });
});

describe("summarizeApiScopes", () => {
  test("the whole catalog reads as full access", () => {
    const summary = summarizeApiScopes({ scopes: [...API_SCOPE_NAMES] });

    expect(summary.isFullAccess).toBe(true);
    expect(summary.isReadOnly).toBe(false);
    expect(summary.scopeCount).toBe(API_SCOPE_NAMES.length);
    expect(summary.resources).toEqual([...new Set(API_SCOPE_NAMES.map(apiScopeResource))]);
  });

  test("a team key holding every team scope is full access for its audience", () => {
    const summary = summarizeApiScopes({ scopes: [...TEAM_KEY_SCOPES], teamId: "team_1" });

    expect(summary.isFullAccess).toBe(true);
  });

  test("the team catalog is not full access on a personal credential", () => {
    const summary = summarizeApiScopes({ scopes: [...TEAM_KEY_SCOPES] });

    expect(summary.isFullAccess).toBe(false);
  });

  test("read actions only make a read-only grant", () => {
    const summary = summarizeApiScopes({ scopes: ["teams:read", "billing:read"] });

    expect(summary.isReadOnly).toBe(true);
    expect(summary.resources).toEqual(["teams", "billing"]);
  });

  test("resources follow catalog order whatever order the grant stores them in", () => {
    const summary = summarizeApiScopes({ scopes: ["billing:read", "teams:write", "profile:read"] });

    expect(summary.resources).toEqual(["profile", "teams", "billing"]);
    expect(summary.scopeCount).toBe(3);
  });

  test("duplicate and unknown scopes still count, and unknown resources come last", () => {
    const summary = summarizeApiScopes({
      scopes: ["reports:export", "teams:read", "teams:read", "audit"],
    });

    expect(summary.scopeCount).toBe(3);
    expect(summary.isFullAccess).toBe(false);
    expect(summary.isReadOnly).toBe(false);
    expect(summary.resources).toEqual(["teams", "audit", "reports"]);
  });

  // The audience guard refuses an account-only scope on a team key, so the whole summary has to
  // read the usable scopes — a count or a read-only badge taken from the stored ones would lie.
  test("a team credential summarizes only the scopes its audience may use", () => {
    const accountOnly = API_SCOPE_NAMES.filter((scope) => !TEAM_KEY_SCOPES.includes(scope));

    const summary = summarizeApiScopes({
      scopes: ["teams:read", ...accountOnly],
      teamId: "team_1",
    });

    expect(summary.scopeCount).toBe(1);
    expect(summary.isReadOnly).toBe(true);
    expect(summary.resources).toEqual(["teams"]);
  });

  test("a team credential holding only account-only scopes summarizes as nothing", () => {
    const accountOnly = API_SCOPE_NAMES.filter((scope) => !TEAM_KEY_SCOPES.includes(scope));

    const summary = summarizeApiScopes({ scopes: accountOnly, teamId: "team_1" });

    expect(summary.scopeCount).toBe(0);
    expect(summary.isFullAccess).toBe(false);
    expect(summary.isReadOnly).toBe(false);
    expect(summary.resources).toEqual([]);
  });

  test("an empty grant is neither full nor read-only", () => {
    const summary = summarizeApiScopes({ scopes: [] });

    expect(summary).toEqual({
      scopeCount: 0,
      isFullAccess: false,
      isReadOnly: false,
      resources: [],
    });
  });
});
