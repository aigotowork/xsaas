/** @aiPurpose Inspect and durably recover only the original native Checkout association. */
import "server-only";
import type Stripe from "stripe";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { ID_MAX_LENGTH, BAN_REASON_MAX_LENGTH } from "@xsaas/app/config/constants.ts";
import { readProviderPages } from "../facts/provider";
import { canonical, requireString } from "../../ledger/values";
import type { CheckoutLink } from "../links";
import type { CheckoutRecoveryInspection, CheckoutRecoveryLocal, CheckoutRecoveryLookup, CheckoutRecoveryRuntime, RecoverCheckoutLinkInput, CheckoutLinkRecoveryResult, CheckoutRecoveryProvider, CheckoutSessionObservation } from "./contracts";
import { checkoutSessionStatus, checkoutPaymentStatus } from "./policy";
import { readCheckoutSessionProof } from "./provider";
import { readCheckoutRecoveryState, readCheckoutLinkCommand, saveCheckoutLinkCommand } from "./store";

type RecoveryState = NonNullable<Awaited<ReturnType<typeof readCheckoutRecoveryState>>>;
interface InspectionDetail { inspection: CheckoutRecoveryInspection; link: CheckoutLink | null }

export async function getCheckoutRecovery({ input, runtime }: {
  input: CheckoutRecoveryLookup; runtime: CheckoutRecoveryRuntime;
}): Promise<CheckoutRecoveryLocal | null> {
  validateLookup(input);
  return (await readCheckoutRecoveryState({ input, runtime }))?.local ?? null;
}

export async function inspectCheckoutRecovery({ input, runtime }: {
  input: CheckoutRecoveryLookup & { sessionId?: string }; runtime: CheckoutRecoveryRuntime;
}): Promise<CheckoutRecoveryInspection | null> {
  validateLookup(input);
  if (input.sessionId !== undefined) {
    requireId(input.sessionId);
  }
  const state = await readCheckoutRecoveryState({ input, runtime });
  return state ? (await inspectOriginal({ state, sessionHint: input.sessionId, runtime })).inspection : null;
}

export async function recoverCheckoutLink({ input, actorId, runtime }: {
  input: RecoverCheckoutLinkInput; actorId: string; runtime: CheckoutRecoveryRuntime;
}): Promise<CheckoutLinkRecoveryResult> {
  validateLookup(input);
  for (const value of [input.sessionId, input.requestKey, actorId]) {
    requireId(value);
  }
  requireString(input.reason);
  if (!input.reason.trim() || input.reason.length > BAN_REASON_MAX_LENGTH) {
    throw new ActionError("billing_request_conflict", "checkout_recovery_invalid_reason");
  }
  const replay = await readCheckoutLinkCommand({ input, actorId, runtime });
  if (replay) {
    return replay;
  }
  const state = await readCheckoutRecoveryState({ input, runtime });
  if (!state) {
    throw new ActionError("billing_purchase_not_found", "purchase_not_found");
  }
  const { inspection, link } = await inspectOriginal({ state, sessionHint: input.sessionId, runtime });
  if (inspection.resolution !== "verified_original" || !link || link.sessionId !== input.sessionId) {
    throw new ActionError(inspection.resolution === "conflict" ? "billing_provider_object_mismatch" : "billing_provider_unavailable",
      `checkout_recovery_${inspection.resolution}`);
  }
  return saveCheckoutLinkCommand({ input, actorId, state, link, runtime });
}

async function inspectOriginal({ state, sessionHint, runtime }: {
  state: RecoveryState; sessionHint?: string; runtime: CheckoutRecoveryRuntime;
}): Promise<InspectionDetail> {
  const inspection = initialInspection({ state, now: runtime.now });
  const savedId = state.local.purchase.checkoutSessionId ?? state.local.admissionSessionId;
  if (state.local.link === "conflict") {
    return { inspection: { ...inspection, resolution: "conflict", reasons: ["local_link_conflict"] }, link: null };
  }
  if (savedId && sessionHint && savedId !== sessionHint) {
    return { inspection: { ...inspection, resolution: "conflict", reasons: ["session_hint_conflict"] }, link: null };
  }
  const customerId = state.local.purchase.customerId ?? state.admission?.checkoutContext?.customerId;
  const subscriptionId = state.local.purchase.subscriptionId;
  const paymentIntentId = state.paymentIntentId;
  if (!savedId && !customerId && !subscriptionId && !paymentIntentId) {
    return { inspection: { ...inspection, reasons: ["no_owned_provider_anchor"] }, link: null };
  }
  let provider;
  try {
    provider = await runtime.recovery.createProvider();
  } catch {
    return { inspection: { ...inspection, resolution: "unavailable", reasons: ["provider_unavailable"] }, link: null };
  }
  if (canonical(provider.scope) !== canonical(inspection.scope)) {
    return { inspection: { ...inspection, resolution: "unavailable", reasons: ["provider_scope_changed"] }, link: null };
  }
  inspection.discovery = savedId ? "saved_identity" : customerId ? "owned_customer" : "stored_payment";
  try {
    return await discoverOriginal({ state, inspection, provider, savedId, customerId, subscriptionId, paymentIntentId, sessionHint });
  } catch {
    return { inspection: { ...inspection, resolution: "unavailable", reasons: ["provider_unavailable"] }, link: null };
  }
}

async function discoverOriginal(input: OriginalDiscoveryInput): Promise<InspectionDetail> {
  const { state, inspection, provider, customerId } = input;
  const discovered = await discoverOriginalSession(input);
  if (!discovered.sessionId) {
    return { inspection: discovered.inspection, link: null };
  }
  const sessionId = discovered.sessionId;
  const session = await provider.retrieveSession({ sessionId });
  if (session.id !== sessionId) {
    return { inspection: { ...inspection, resolution: "conflict", reasons: ["session_identity_mismatch"] }, link: null };
  }
  const proof = await readCheckoutSessionProof({
    provider, purchase: {
      ...state.local.purchase,
      checkoutSessionId: sessionId, customerId: customerId ?? state.local.purchase.customerId
    }, returnUrl: state.returnUrl, session
  });
  inspection.coverage = "complete";
  inspection.candidates = [proof.observation];
  inspection.reasons = proof.observation.reasons;
  inspection.resolution = proof.observation.identity === "verified" ? "verified_original"
    : proof.observation.identity === "mismatch" ? "conflict" : "incomplete";
  inspection.sessionId = proof.link?.sessionId ?? null;
  return { inspection, link: proof.link };
}

function initialInspection({ state, now }: { state: RecoveryState; now: number }): CheckoutRecoveryInspection {
  const binding = state.local.purchase.binding;
  return {
    local: state.local, observedAt: now, scope: { provider: binding.provider, accountId: binding.accountId, mode: binding.mode },
    discovery: "not_performed", coverage: "not_performed", candidates: [], resolution: "incomplete", sessionId: null, reasons: []
  };
}

function candidateObservation(session: Stripe.Checkout.Session): CheckoutSessionObservation {
  return {
    sessionId: session.id,
    status: checkoutSessionStatus(session.status), paymentStatus: checkoutPaymentStatus(session.payment_status),
    customerId: null, subscriptionId: null, invoiceId: null, expiresAt: session.expires_at * 1000,
    identity: "incomplete", reasons: ["population_incomplete"]
  };
}

function validateLookup(input: CheckoutRecoveryLookup): void {
  requireId(input.purchaseId);
  requireId(input.target.workspaceId);
  if (input.target.resource) {
    requireId(input.target.resource.kind);
    requireId(input.target.resource.id);
  }
}

function requireId(value: string): void {
  requireString(value);
  if (value.length > ID_MAX_LENGTH) {
    throw new ActionError("billing_request_conflict", "checkout_recovery_invalid_input");
  }
}

async function discoverOriginalSession({ state, inspection, provider, savedId, customerId, subscriptionId, paymentIntentId, sessionHint }: OriginalDiscoveryInput): Promise<{
  sessionId: string | null; inspection: CheckoutRecoveryInspection;
}> {
  if (savedId) {
    return { sessionId: savedId, inspection };
  }
  const page = await readProviderPages({
    fetchPage: (cursor) => provider.listSessions({
      cursor,
      ...(customerId ? { customerId } : subscriptionId ? { subscriptionId } : { paymentIntentId: paymentIntentId! })
    })
  });
  const sessions = page.data.filter((session) => session.client_reference_id === state.row.id);
  const complete = page.complete && new Set(page.data.map((session) => session.id)).size === page.data.length;
  inspection.coverage = complete ? "complete" : "incomplete";
  inspection.candidates = sessions.map(candidateObservation);
  if (!complete) {
    return { sessionId: null, inspection: { ...inspection, reasons: ["population_incomplete"] } };
  }
  if (sessions.length === 0) {
    return { sessionId: null, inspection: { ...inspection, resolution: "no_match_in_population", reasons: ["no_match_in_population"] } };
  }
  if (sessions.length > 1) {
    return { sessionId: null, inspection: { ...inspection, resolution: "ambiguous", reasons: ["multiple_original_sessions"] } };
  }
  const sessionId = sessions[0].id;
  if (sessionHint && sessionHint !== sessionId) {
    return { sessionId: null, inspection: { ...inspection, resolution: "conflict", reasons: ["session_hint_conflict"] } };
  }
  return { sessionId, inspection };
}

interface OriginalDiscoveryInput {
  state: RecoveryState; inspection: CheckoutRecoveryInspection; provider: CheckoutRecoveryProvider; savedId: string | null;
  customerId?: string | null; subscriptionId: string | null; paymentIntentId: string | null; sessionHint?: string;
}
