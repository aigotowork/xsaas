/** @aiPurpose Bind one generated local setup command to the explicitly selected test account and original inputs. */
import { ID_MAX_LENGTH } from "@xsaas/app/config/constants.ts";
import { canonical } from "@xsaas/saas-server/modules/billing/ledger/values.ts";
import { validateSandboxOverlayAuthority } from "../subscription-renewal/overlay/source.ts";
import type { SandboxCheckoutRecoveryAuthority } from "./contracts";

export const CHECKOUT_RECOVERY_SANDBOX_ACCOUNT_ID = "acct_1QS3M1LcluBJMvIO";
export const CHECKOUT_RECOVERY_SETUP_PATH = "/__promotion_sandbox_checkout_recovery";
export const CHECKOUT_RECOVERY_CAPABILITY_HEADER = "x-promotion-checkout-capability";
const MAX_RETURN_URL_LENGTH = 2000;
const MAX_SETUP_BODY_BYTES = 1024;
const MAX_SETUP_QUANTITY = 100;

export function validateCheckoutRecoveryAuthority(authority: SandboxCheckoutRecoveryAuthority): void {
  validateSandboxOverlayAuthority(authority);
  requireSetup(authority.accountId === CHECKOUT_RECOVERY_SANDBOX_ACCOUNT_ID && authority.mode === "test"
    && authority.apiVersion === "2026-08-26.dahlia", "provider_authority");
  const input = authority.checkout;
  requireId(authority.staffUserId);
  requireSetup(Object.keys(input).every((key) => ["target", "productRef", "quantity", "actorId", "requestKey", "returnUrl", "discount"].includes(key)), "checkout_shape");
  for (const value of [input.actorId, input.requestKey, input.target.workspaceId, input.productRef.id]) {
    requireId(value);
  }
  requireSetup(Object.keys(input.target).every((key) => ["workspaceId", "resource"].includes(key))
    && Object.keys(input.productRef).sort().join(",") === "id,revision", "checkout_shape");
  if (input.target.resource) {
    requireSetup(Object.keys(input.target.resource).sort().join(",") === "id,kind", "target_shape");
    requireId(input.target.resource.kind);
    requireId(input.target.resource.id);
  }
  requireSetup(Number.isSafeInteger(input.productRef.revision) && input.productRef.revision > 0
    && Number.isSafeInteger(input.quantity) && input.quantity > 0 && input.quantity <= MAX_SETUP_QUANTITY, "checkout_quantity");
  requireSetup(typeof input.returnUrl === "string" && input.returnUrl.length <= MAX_RETURN_URL_LENGTH, "return_url");
  const url = new URL(input.returnUrl);
  requireSetup(["http:", "https:"].includes(url.protocol) && loopbackHostname(url.hostname) && !url.username && !url.password, "return_url");
  if (input.discount) {
    requireSetup(Object.keys(input.discount).every((key) => ["code", "campaignId", "ruleKey"].includes(key)), "discount_shape");
    for (const value of Object.values(input.discount)) {
      requireId(value);
    }
  }
}

export function checkoutSetupCommand(authority: SandboxCheckoutRecoveryAuthority): string {
  const { capability: __capability, ...scope } = authority;
  return canonical(scope);
}

export async function readCheckoutSetupEnvelope({ request, authority }: {
  request: Request; authority: SandboxCheckoutRecoveryAuthority;
}): Promise<"prepare" | "read" | "cleanup"> {
  validateCheckoutRecoveryAuthority(authority);
  const url = new URL(request.url);
  requireSetup(request.method === "POST" && loopbackHostname(url.hostname)
    && url.origin === new URL(authority.checkout.returnUrl).origin, "local_request");
  requireSetup(request.headers.get(CHECKOUT_RECOVERY_CAPABILITY_HEADER) === authority.capability, "capability");
  const length = request.headers.get("content-length");
  requireSetup(length === null || Number(length) <= MAX_SETUP_BODY_BYTES, "envelope_size");
  const reader = request.body?.getReader();
  requireSetup(reader !== undefined, "envelope_body");
  let bytes = 0;
  const chunks: Uint8Array[] = [];
  while (true) {
    const { value, done } = await reader.read();
    if (done) {
      break;
    }
    bytes += value.byteLength;
    if (bytes > MAX_SETUP_BODY_BYTES) {
      await reader.cancel();
      throw new Error("sandbox_checkout_recovery:envelope_size");
    }
    chunks.push(value);
  }
  const body = new Uint8Array(bytes);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  const parsed: unknown = JSON.parse(new TextDecoder().decode(body));
  requireSetup(isRecord(parsed) && Object.keys(parsed).sort().join(",") === "kind,runId" && parsed.runId === authority.runId, "envelope_shape");
  switch (parsed.kind) {
    case "prepare": return "prepare";
    case "read": return "read";
    case "cleanup": return "cleanup";
    default: throw new Error("sandbox_checkout_recovery:envelope_kind");
  }
}

export function sandboxCheckoutRecoveryOverlaySource(authority: SandboxCheckoutRecoveryAuthority): string {
  validateCheckoutRecoveryAuthority(authority);
  return `import original from "./worker-entrypoint.ts";
import { requireApplicationBilling } from "@xsaas/saas-server/composition/billing/application.ts";
import { dispatchSandboxCheckoutRecovery } from "@xsaas/tooling/promotion/stripe-sandbox/checkout-recovery/overlay.ts";
import type { SandboxCheckoutRecoveryAuthority } from "@xsaas/tooling/promotion/stripe-sandbox/checkout-recovery/contracts.ts";
const authority: SandboxCheckoutRecoveryAuthority = ${JSON.stringify(authority)};
export default { ...original, async fetch(request: Request, env: Env, context: ExecutionContext) {
  const response = await dispatchSandboxCheckoutRecovery({ request, authority, database: env.D1_DB, stripe: requireApplicationBilling().getProvider });
  return response ?? original.fetch(request, env, context);
} };
`;
}

export function requireSetup(condition: unknown, code: string): asserts condition {
  if (!condition) {
    throw new Error("sandbox_checkout_recovery:" + code);
  }
}

function requireId(value: unknown): asserts value is string {
  requireSetup(typeof value === "string" && value.length > 0 && value.length <= ID_MAX_LENGTH, "input_id");
}
function loopbackHostname(value: string): boolean {
  return ["127.0.0.1", "localhost", "[::1]"].includes(value);
}
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
