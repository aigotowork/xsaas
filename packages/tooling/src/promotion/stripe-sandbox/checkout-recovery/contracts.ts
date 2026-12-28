import type { BillingTarget } from "@xsaas/saas-server/modules/billing/catalog/contracts.ts";
import type { Purchase, StartCheckoutInput } from "@xsaas/saas-server/modules/billing/commerce/contracts.ts";
import type { SandboxOverlayAuthority } from "../subscription-renewal/overlay/source";

export interface SandboxCheckoutRecoveryAuthority extends SandboxOverlayAuthority {
  mode: "test";
  apiVersion: "2026-08-26.dahlia";
  staffUserId: string;
  checkout: StartCheckoutInput;
}

/** Original buyer request identity; staff recovery generates its own independent command key. */
export interface SandboxCheckoutRecoveryOriginal {
  purchaseId: string;
  target: BillingTarget;
  sessionId: string;
  admissionId: string;
  customerId: string;
  actorId: string;
  workspaceId: string;
  requestKey: string;
}
export interface SandboxCheckoutNativeOriginal {
  purchase: Purchase;
  admissionId: string;
  admissionSessionId: string | null;
}
export interface SandboxCheckoutSetupRecord {
  schemaVersion: 1;
  command: string;
  phase: "attempted" | "captured";
  purchaseId: string;
  admissionId: string;
  customerId: string;
  original: SandboxCheckoutRecoveryOriginal | null;
}
export interface SandboxCheckoutSetupResult {
  status: "ready" | "linked" | "unknown" | "refused";
  original: SandboxCheckoutRecoveryOriginal | null;
  purchaseId: string | null;
  reason: "original_unlinked" | "original_already_linked" | "no_observed_session" | "setup_incomplete" | "setup_refused";
}
export interface SandboxCheckoutCleanupResult {
  status: "expired" | "already_expired" | "retained" | "unknown";
  sessionId: string | null;
  reason: "owned_open_unpaid_expired" | "already_expired" | "not_open_unpaid" | "no_observed_session";
}
