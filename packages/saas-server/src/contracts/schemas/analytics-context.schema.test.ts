/** @aiPurpose Keep browser attribution input separate from server-owned account and capability replacement. */
import { expect, test } from "vitest";
import { analyticsContextRevokeSchema, analyticsContextSyncSchema } from "./analytics-context.schema.ts";

const browserContext = {
  contextToken: "a".repeat(64),
  clientId: "123456.987654",
  sessionId: "1730000000",
  consentRevision: "consent_1",
};

test("browser input cannot choose the account or the cookie capability being replaced", () => {
  const result = analyticsContextSyncSchema.parse({
    ...browserContext,
    userId: "different-account",
    previousToken: "b".repeat(64),
    sourceSurface: "provider",
    expiresAt: Number.MAX_SAFE_INTEGER,
  });
  expect(result).toEqual(browserContext);
});

test("tag context rejects raw URLs and coerced identifiers while allowing absent session attribution", () => {
  expect(analyticsContextSyncSchema.safeParse({ ...browserContext, clientId: "https://private.test/?token=secret" }).success).toBe(false);
  expect(analyticsContextSyncSchema.safeParse({ ...browserContext, sessionId: 1730000000 }).success).toBe(false);
  expect(analyticsContextSyncSchema.safeParse({ ...browserContext, contextToken: "a".repeat(63) }).success).toBe(false);
  const { sessionId: __sessionId, ...withoutSession } = browserContext;
  expect(analyticsContextSyncSchema.parse(withoutSession)).toEqual(withoutSession);
});

test("cookie-backed withdrawal accepts no token, while an explicit capability must have its exact shape", () => {
  expect(analyticsContextRevokeSchema.parse({})).toEqual({});
  expect(analyticsContextRevokeSchema.parse({ contextToken: browserContext.contextToken })).toEqual({
    contextToken: browserContext.contextToken,
  });
  expect(analyticsContextRevokeSchema.safeParse({ contextToken: "" }).success).toBe(false);
  expect(analyticsContextRevokeSchema.safeParse({ contextToken: "a".repeat(65) }).success).toBe(false);
});
