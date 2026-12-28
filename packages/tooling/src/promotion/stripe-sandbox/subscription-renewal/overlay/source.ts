/** @aiPurpose Node-safe generation and authority validation for the isolated local renewal wrapper. */
const SECRET_BYTES = 32;

/** @aiUsage Generate only inside the parent's isolated fixture; production worker-entrypoint never imports this module. */
export function sandboxRenewalOverlaySource({ runId, accountId, capability }: SandboxOverlayAuthority): string {
  validateSandboxOverlayAuthority({ runId, accountId, capability });
  return `import original from "./worker-entrypoint.ts";
import { requireApplicationBilling } from "@xsaas/saas-server/composition/billing/application.ts";
import { dispatchSandboxRenewalOverlay } from "@xsaas/tooling/promotion/stripe-sandbox/subscription-renewal/overlay.ts";
const authority = ${JSON.stringify({ runId, accountId, capability })};
export default { ...original, async fetch(request: Request, env: Env, context: ExecutionContext) {
  const response = await dispatchSandboxRenewalOverlay({ request, authority,
    database: env.D1_DB, stripe: requireApplicationBilling().getProvider });
  return response ?? original.fetch(request, env, context);
} };
`;
}

/** @aiUsage Shared by config-time generation and runtime envelope signing/verification. */
export function validateSandboxOverlayAuthority(authority: SandboxOverlayAuthority): void {
  if (!/^[a-z0-9][a-z0-9-]{0,63}$/.test(authority.runId) || !/^acct_[A-Za-z0-9]+$/.test(authority.accountId)
    || !new RegExp("^[a-f0-9]{" + SECRET_BYTES * 2 + "}$").test(authority.capability)) {
    throw new Error("sandbox_renewal_overlay:authority");
  }
}

export interface SandboxOverlayAuthority { runId: string; accountId: string; capability: string }
