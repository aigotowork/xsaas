/** @aiPurpose Authenticate only the existing isolated runner's immutable renewal command. */
import type Stripe from "stripe";
import type { SandboxNativeRenewalInput } from "./native-clock";
import type { SandboxNativeRecoveryInput } from "../invoice-recovery/native";
import { canonical } from "@xsaas/saas-server/modules/billing/ledger/values.ts";
import { validateSandboxOverlayAuthority, type SandboxOverlayAuthority } from "./overlay/source";
export { sandboxRenewalOverlaySource, type SandboxOverlayAuthority } from "./overlay/source";

const MAX_ENVELOPE_BYTES = 16_384;

export async function dispatchSandboxRenewalOverlay({ request, authority, database, stripe }: {
  request: Request; authority: SandboxOverlayAuthority; database: D1Database; stripe: () => Promise<Stripe>;
}): Promise<Response | null> {
  const url = new URL(request.url);
  if (url.pathname !== "/__promotion_sandbox_renewal") {
    return null;
  }
  if (request.method !== "POST" || !["127.0.0.1", "localhost", "[::1]"].includes(url.hostname)) {
    return new Response(null, { status: 404 });
  }
  try {
    const input = await readSandboxRenewalEnvelope({ body: await request.text(), authority });
    let result: unknown;
    if ("kind" in input && input.kind === "invoice_recovery") {
      const { settleNativeSandboxRecovery } = await import("../invoice-recovery/native");
      result = await settleNativeSandboxRecovery({ input, database, stripe: await stripe() });
    } else {
      const { settleNativeSandboxRenewal } = await import("./native-clock");
      result = await settleNativeSandboxRenewal({ input: input as SandboxNativeRenewalInput, database, stripe: await stripe() });
    }
    return Response.json(result, { headers: { "cache-control": "no-store" } });
  } catch {
    return Response.json({ error: "sandbox_renewal_refused" }, { status: 409, headers: { "cache-control": "no-store" } });
  }
}

/** @aiUsage Call with the exact persisted advance command and original native scope, not browser-supplied time. */
export async function signSandboxRenewalEnvelope({ input, authority }: { input: SandboxNativeRenewalInput | SandboxNativeRecoveryInput; authority: SandboxOverlayAuthority }): Promise<string> {
  validateInput({ input, authority });
  const payload = JSON.stringify(input);
  check(new TextEncoder().encode(payload).length <= MAX_ENVELOPE_BYTES, "envelope_size");
  const key = await capabilityKey(authority.capability);
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload));
  return JSON.stringify({ payload, signature: hex(new Uint8Array(signature)) });
}

export async function readSandboxRenewalEnvelope({ body, authority }: { body: string; authority: SandboxOverlayAuthority }): Promise<SandboxNativeRenewalInput | SandboxNativeRecoveryInput> {
  validateSandboxOverlayAuthority(authority);
  check(new TextEncoder().encode(body).length <= MAX_ENVELOPE_BYTES * 2, "envelope_size");
  const parsed: unknown = JSON.parse(body);
  check(isRecord(parsed) && Object.keys(parsed).sort().join(",") === "payload,signature"
    && typeof parsed.payload === "string" && typeof parsed.signature === "string"
    && /^[a-f0-9]{64}$/.test(parsed.signature), "envelope_shape");
  const signature = Uint8Array.from(parsed.signature.match(/../g)!, (part) => Number.parseInt(part, 16));
  check(await crypto.subtle.verify("HMAC", await capabilityKey(authority.capability), signature,
    new TextEncoder().encode(parsed.payload)), "envelope_signature");
  const input: SandboxNativeRenewalInput | SandboxNativeRecoveryInput = JSON.parse(parsed.payload);
  validateInput({ input, authority });
  return input;
}

function validateInput({ input, authority }: { input: SandboxNativeRenewalInput | SandboxNativeRecoveryInput; authority: SandboxOverlayAuthority }) {
  validateSandboxOverlayAuthority(authority);
  if (isRecoveryInput(input)) {
    validateRecoveryInput({ input, authority });
    return;
  }
  check(isRecord(input) && Object.keys(input).sort().join(",") === "advance,campaignId,campaignRevision,enrollmentId,referrerUserId,referrerWorkspaceId,renewalInvoiceId,ruleKey,scope"
    && input.scope?.runId === authority.runId && input.scope.accountId === authority.accountId
    && input.scope.mode === "test" && input.scope.apiVersion === "2026-08-26.dahlia"
    && input.advance?.phase === "advance" && input.advance.scope?.runId === authority.runId
    && input.advance.scope.accountId === authority.accountId, "envelope_scope");
  validateRenewalIdentity(input);
}

function validateRenewalIdentity(input: SandboxNativeRenewalInput) {
  check(input.renewalInvoiceId?.startsWith("in_")
    && input.renewalInvoiceId !== input.scope.firstInvoiceId && input.enrollmentId && input.campaignId
    && Number.isSafeInteger(input.campaignRevision) && input.campaignRevision > 0 && input.ruleKey
    && input.referrerUserId && input.referrerWorkspaceId, "envelope_scope");
}

function validateRecoveryInput({ input, authority }: { input: SandboxNativeRecoveryInput; authority: SandboxOverlayAuthority }) {
    check(input.kind === "invoice_recovery" && Object.keys(input).sort().join(",") === "kind,original,plan,stage,thirdInvoiceId"
      && ["unsettled", "paid"].includes(input.stage) && input.thirdInvoiceId?.startsWith("in_"), "recovery_envelope_shape");
    check(!isRecoveryInput(input.original), "recovery_envelope_shape");
    validateInput({ input: input.original, authority });
    const { plan, original } = input;
    check(plan?.schemaVersion === 1 && canonical(plan.scope) === canonical(original.scope)
      && plan.clockId === original.advance.clockId && plan.secondInvoiceId === original.renewalInvoiceId
      && input.thirdInvoiceId !== plan.secondInvoiceId && input.thirdInvoiceId !== original.scope.firstInvoiceId
      && ["decline", "authentication"].includes(plan.experiment) && Number.isSafeInteger(plan.preparedAt)
      && Number.isSafeInteger(plan.boundary) && plan.boundary > original.advance.frozenTimeSeconds
      && plan.keyPrefix === "promotion-sandbox:" + authority.runId + ":" + original.scope.purchaseId + ":p3:" + plan.experiment,
    "recovery_envelope_scope");
}

async function capabilityKey(capability: string) {
  return crypto.subtle.importKey("raw", new TextEncoder().encode(capability), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

function hex(bytes: Uint8Array) {
  return [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isRecoveryInput(value: unknown): value is SandboxNativeRecoveryInput {
  return isRecord(value) && "kind" in value;
}

function check(condition: unknown, code: string): asserts condition {
  if (!condition) {
    throw new Error("sandbox_renewal_overlay:" + code);
  }
}

