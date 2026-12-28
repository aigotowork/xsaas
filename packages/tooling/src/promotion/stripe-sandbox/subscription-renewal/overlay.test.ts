import { expect, test, vi } from "vitest";
import { renewalFixture } from "./fixtures";
import { dispatchSandboxRenewalOverlay, readSandboxRenewalEnvelope, sandboxRenewalOverlaySource, signSandboxRenewalEnvelope } from "./overlay";
import type { SandboxNativeRenewalInput } from "./native-clock";

function envelopeFixture() {
  const { scope, evidence } = renewalFixture();
  const authority = { runId: scope.runId, accountId: scope.accountId, capability: "a".repeat(64) };
  const input: SandboxNativeRenewalInput = { scope, advance: evidence.advance, renewalInvoiceId: evidence.invoice.id,
    enrollmentId: "enrollment", campaignId: "campaign", campaignRevision: 1, ruleKey: "rebate",
    referrerUserId: "referrer", referrerWorkspaceId: "referrer-workspace" };
  return { input, authority };
}

test("only the exact signed persisted command envelope is accepted, including intentional replay", async () => {
  const fixture = envelopeFixture();
  const body = await signSandboxRenewalEnvelope(fixture);
  expect(await readSandboxRenewalEnvelope({ body, authority: fixture.authority })).toEqual(fixture.input);
  expect(await readSandboxRenewalEnvelope({ body, authority: fixture.authority })).toEqual(fixture.input);
});

test.each(["unsigned", "changed_invoice", "changed_clock", "wrong_secret", "wrong_run", "wrong_account", "arbitrary_time", "oversized"])("rejects %s before native execution", async (kind) => {
  const fixture = envelopeFixture();
  let body = await signSandboxRenewalEnvelope(fixture);
  if (kind === "unsigned") {
    body = JSON.stringify(fixture.input);
  }
  if (kind === "changed_invoice") {
    body = body.replaceAll("in_renewal", "in_foreign");
  }
  if (kind === "changed_clock") {
    body = body.replaceAll("clock_owned", "clock_foreign");
  }
  if (kind === "wrong_secret") {
    fixture.authority.capability = "b".repeat(64);
  }
  if (kind === "wrong_run") {
    fixture.authority.runId = "foreign";
  }
  if (kind === "wrong_account") {
    fixture.authority.accountId = "acct_foreign";
  }
  if (kind === "arbitrary_time") {
    Object.assign(fixture.input, { now: Date.now() });
    await expect(signSandboxRenewalEnvelope(fixture)).rejects.toThrow("envelope_scope");
    return;
  }
  if (kind === "oversized") {
    body = "x".repeat(100_000);
  }
  await expect(readSandboxRenewalEnvelope({ body, authority: fixture.authority })).rejects.toThrow("sandbox_renewal_overlay:");
});

test.each([
  { url: "http://localhost/app", method: "GET", status: null },
  { url: "http://localhost/__promotion_sandbox_renewal", method: "GET", status: 404 },
  { url: "https://remote.invalid/__promotion_sandbox_renewal", method: "POST", status: 404 },
  { url: "http://127.0.0.1/__promotion_sandbox_renewal", method: "POST", status: 409 },
])("route $url $method refuses or delegates before provider/database access", async ({ url, method, status }) => {
  const { authority } = envelopeFixture();
  const database = {} as D1Database;
  const stripe = vi.fn(async () => { throw new Error("provider_must_not_run"); });
  const response = await dispatchSandboxRenewalOverlay({ request: new Request(url, { method }), authority, database, stripe });
  expect(response?.status ?? null).toBe(status);
  expect(stripe).not.toHaveBeenCalled();
});

test("generates valid TypeScript and retains the real worker fetch and scheduled exports", async () => {
  const { authority } = envelopeFixture();
  const source = sandboxRenewalOverlaySource(authority);
  const { transform } = await import("esbuild");
  const compiled = await transform(source, { loader: "ts", format: "esm" });
  expect(compiled.warnings).toEqual([]);
  expect(compiled.code).toContain("original.fetch(request, env, context)");
});

test.each(["run", "account", "short_capability", "nonhex_capability"])("source generation and signed runtime share the same %s authority refusal", async (kind) => {
  const fixture = envelopeFixture();
  if (kind === "run") {
    fixture.authority.runId = "../foreign";
  } else if (kind === "account") {
    fixture.authority.accountId = "foreign";
  } else {
    fixture.authority.capability = kind === "short_capability" ? "a".repeat(63) : "g".repeat(64);
  }
  expect(() => sandboxRenewalOverlaySource(fixture.authority)).toThrow("sandbox_renewal_overlay:authority");
  await expect(signSandboxRenewalEnvelope(fixture)).rejects.toThrow("sandbox_renewal_overlay:authority");
});
