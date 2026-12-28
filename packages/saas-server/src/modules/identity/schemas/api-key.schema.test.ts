import { describe, expect, test } from "vitest";

import { API_KEY_MAX_EXPIRY_DAYS, API_KEY_NAME_MAX_LENGTH } from "@xsaas/app/config/constants.ts";
import { API_SCOPE_NAMES, TEAM_KEY_SCOPES, isAccountOnlyScope } from "@xsaas/saas-server/runtime/operation/scopes.ts";
import { createApiKeySchema, updateApiKeyScopesSchema } from "@xsaas/saas-server/modules/identity/schemas/api-key.schema.ts";
import { apiKeyIdParamSchema } from "@xsaas/saas-server/modules/api/schemas/api-keys.schema.ts";

function parse(input: unknown) {
  return createApiKeySchema.safeParse(input);
}

function parseValid(input: unknown) {
  return createApiKeySchema.parse(input);
}

const VALID_SCOPE = API_SCOPE_NAMES[0];

describe("createApiKeySchema", () => {
  test("accepts a name with every catalog scope", () => {
    expect(parseValid({ name: "CI", scopes: [...API_SCOPE_NAMES] }).scopes).toEqual(API_SCOPE_NAMES);
  });

  test("trims the name and rejects a whitespace-only one", () => {
    expect(parseValid({ name: "  CI  ", scopes: [VALID_SCOPE] }).name).toBe("CI");
    expect(parse({ name: "   ", scopes: [VALID_SCOPE] }).success).toBe(false);
  });

  test("enforces the shared name length limit", () => {
    expect(parse({ name: "a".repeat(API_KEY_NAME_MAX_LENGTH), scopes: [VALID_SCOPE] }).success).toBe(true);
    expect(parse({ name: "a".repeat(API_KEY_NAME_MAX_LENGTH + 1), scopes: [VALID_SCOPE] }).success).toBe(false);
  });

  test("requires at least one scope and rejects unknown ones", () => {
    expect(parse({ name: "CI", scopes: [] }).success).toBe(false);
    expect(parse({ name: "CI", scopes: ["definitely:not-a-scope"] }).success).toBe(false);
  });

  test("AK-C02 refuses a scope array above the catalog ceiling even when every entry is valid", () => {
    expect(parse({
      name: "CI",
      scopes: Array.from({ length: API_SCOPE_NAMES.length + 1 }, () => VALID_SCOPE),
    }).success).toBe(false);
  });

  // The audience rule lives in `createApiKey`, not here: the schema takes the pair so the service
  // can answer with a detail naming the offending scopes. See its integration tests.
  const ACCOUNT_ONLY_SCOPE = API_SCOPE_NAMES.find(isAccountOnlyScope);

  test.skipIf(!ACCOUNT_ONLY_SCOPE)("parses an account-only scope with a teamId and leaves the refusal to the service", () => {
    expect(parse({ name: "CI", scopes: [ACCOUNT_ONLY_SCOPE!], teamId: "team_1" }).success).toBe(true);
  });

  test("accepts every team-key scope alongside a teamId", () => {
    expect(parse({ name: "CI", scopes: [...TEAM_KEY_SCOPES], teamId: "team_1" }).success).toBe(true);
  });

  test("expiry is optional and bounded", () => {
    expect(parseValid({ name: "CI", scopes: [VALID_SCOPE] }).expiresInDays).toBeUndefined();
    expect(parse({ name: "CI", scopes: [VALID_SCOPE], expiresInDays: 1 }).success).toBe(true);
    expect(parse({ name: "CI", scopes: [VALID_SCOPE], expiresInDays: API_KEY_MAX_EXPIRY_DAYS }).success).toBe(true);
    expect(parse({ name: "CI", scopes: [VALID_SCOPE], expiresInDays: 0 }).success).toBe(false);
    expect(parse({ name: "CI", scopes: [VALID_SCOPE], expiresInDays: 1.5 }).success).toBe(false);
    expect(parse({ name: "CI", scopes: [VALID_SCOPE], expiresInDays: API_KEY_MAX_EXPIRY_DAYS + 1 }).success)
      .toBe(false);
  });

  // Validation copy is localized from stable keys, so no schema message may be inline English.
  test("emits localized validation keys only", () => {
    const result = parse({ name: "", scopes: [] });

    expect(result.success).toBe(false);
    for (const issue of result.error?.issues ?? []) {
      expect(issue.message.startsWith("Validation.")).toBe(true);
    }
  });
});

test("API key operation params require a key id", () => {
  expect(apiKeyIdParamSchema.safeParse({ keyId: "akey_123" }).success).toBe(true);
  expect(apiKeyIdParamSchema.safeParse({ keyId: "" }).success).toBe(false);
});

describe("updateApiKeyScopesSchema", () => {
  test("takes a key id with the full replacement scope set", () => {
    const parsed = updateApiKeyScopesSchema.parse({
      keyId: "akey_123",
      scopes: [...API_SCOPE_NAMES],
    });

    expect(parsed).toEqual({ keyId: "akey_123", scopes: API_SCOPE_NAMES });
  });

  test("rejects a missing key id, an empty scope set, and an unknown scope", () => {
    for (const input of [
      { keyId: "", scopes: [VALID_SCOPE] },
      { scopes: [VALID_SCOPE] },
      { keyId: "akey_123", scopes: [] },
      { keyId: "akey_123", scopes: ["definitely:not-a-scope"] },
    ]) {
      expect(updateApiKeyScopesSchema.safeParse(input).success).toBe(false);
    }
  });

  // The edit path deliberately cannot re-issue a name or extend a life; both are dropped, not read.
  test("AK-L01 accepts only identity and replacement scopes, dropping forged ownership and secret fields", () => {
    const parsed = updateApiKeyScopesSchema.parse({
      keyId: "akey_123",
      scopes: [VALID_SCOPE],
      name: "renamed",
      expiresInDays: 30,
      expiresAt: "2099-01-01T00:00:00.000Z",
      userId: "another-user",
      teamId: "another-team",
      secret: "must-not-be-read",
      keyHash: "must-not-be-written",
    });

    expect(Object.keys(parsed).sort()).toEqual(["keyId", "scopes"]);
  });
});
