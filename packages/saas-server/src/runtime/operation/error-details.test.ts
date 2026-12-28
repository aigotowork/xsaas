import { readFileSync } from "node:fs";

import { describe, expect, test } from "vitest";

import { MAX_API_KEYS_PER_TEAM, MAX_API_KEYS_PER_USER } from "@xsaas/app/config/constants.ts";
import { PROBLEM_DETAIL_BY_MESSAGE_KEY, resolveKeyedProblemDetail } from "@xsaas/saas-server/runtime/operation/error-details.ts";

// Every keyed refusal these modules can throw is reachable over REST and MCP, where an unlisted
// key collapses to the per-status sentence — the one thing the repo rule forbids for an actionable
// refusal. Scanning the source keeps the audit honest as new throws are added.
const AUDITED_MODULES = [
  new URL("../../modules/api-keys/api-keys.ts", import.meta.url),
  new URL("../../modules/api-keys/feature.ts", import.meta.url),
  new URL("./audience-guards.ts", import.meta.url),
  new URL("../../composition/teams/authority.ts", import.meta.url),
];

// Matches the `{ key: "Client.…" }` form of `new ActionError(code, message)`; the plain-string form
// is already prose and needs no row.
const KEYED_MESSAGE_PATTERN = /\bkey:\s*"([^"]+)"/g;

function keyedMessagesThrownIn(module: URL): string[] {
  const source = readFileSync(module, "utf8");

  return Array.from(source.matchAll(KEYED_MESSAGE_PATTERN)).map(
    ([, key]) => key,
  );
}

describe("keyed refusals reachable from the API", () => {
  test.each(AUDITED_MODULES)("every key thrown in %s has a problem-detail row", (module) => {
    const keys = keyedMessagesThrownIn(module);

    expect(keys.length).toBeGreaterThan(0);

    const missing = keys.filter((key) => !Object.hasOwn(PROBLEM_DETAIL_BY_MESSAGE_KEY, key));

    expect(missing).toEqual([]);
  });

  test("no row resolves to an empty or catalog-key detail", () => {
    for (const key of Object.keys(PROBLEM_DETAIL_BY_MESSAGE_KEY)) {
      const detail = resolveKeyedProblemDetail({
        messageKey: key,
        messageParams: { max: 1, seats: 1, teamId: "team_1", scopes: "profile:read" },
      });

      expect(detail).toBeTruthy();
      expect(detail).not.toMatch(/^(Client|Validation|Emails|Blog)\./);
    }
  });

  // The cap and the way out are the whole point of the row: an agent at the limit must not be told
  // only that its request failed a precondition.
  test.each([
    ["Client.Settings.ApiKeys.errorUserLimitReached", MAX_API_KEYS_PER_USER],
    ["Client.Settings.ApiKeys.errorTeamLimitReached", MAX_API_KEYS_PER_TEAM],
  ] as const)("%s names its limit", (key, max) => {
    const detail = resolveKeyedProblemDetail({ messageKey: key, messageParams: { max } });

    expect(detail).toContain(String(max));
    expect(detail).toMatch(/revoke/i);
  });

  test.each(["Client.Example.unmappedReason", "toString", "constructor", "__proto__"])("unmapped or inherited reason %s has no native detail", (messageKey) => {
    expect(resolveKeyedProblemDetail({ messageKey })).toBeUndefined();
  });

  test("native machine reasons do not require the selected application's human catalog", () => {
    expect(resolveKeyedProblemDetail({ messageKey: "Client.Auth.ResetPassword.errorTokenExpired" }))
      .toBe("The password-reset link has expired. Request a new reset link.");
  });

  test.each([1, 2])("seat detail preserves numeric interpolation and singular/plural at %i", (seats) => {
    expect(resolveKeyedProblemDetail({ messageKey: "Client.Dashboard.Teams.seatLimitReached", messageParams: { seats } }))
      .toContain(`includes ${seats} seat${seats === 1 ? "" : "s"},`);
  });

  test("audience and scope detail factories retain the native command parameters", () => {
    expect(resolveKeyedProblemDetail({ messageKey: "Client.Settings.ApiKeys.errorTeamKeyOtherTeam", messageParams: { teamId: "workspace-one" } }))
      .toContain("team workspace-one");
    expect(resolveKeyedProblemDetail({ messageKey: "Client.Settings.ApiKeys.errorTeamKeyAccountScope", messageParams: { scopes: "profile:read,api-keys:write" } }))
      .toContain("(profile:read,api-keys:write)");
  });
});
