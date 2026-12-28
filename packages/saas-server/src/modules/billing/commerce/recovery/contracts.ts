import type Stripe from "stripe";
import type { BillingTarget } from "../../catalog/contracts";
import type { ProviderScope, Purchase } from "../contracts";
import type { CommerceRuntime } from "../runtime";

export interface CheckoutRecoveryLookup { purchaseId: string; target: BillingTarget }
export interface RecoverCheckoutLinkInput extends CheckoutRecoveryLookup { sessionId: string; requestKey: string; reason: string }
export interface CheckoutLinkRecoveryResult {
  purchaseId: string; sessionId: string; admissionId: string | null; requestKey: string; replayed: boolean;
}
export interface CheckoutRecoveryLocal {
  purchase: Purchase;
  admissionId: string | null;
  admissionSessionId: string | null;
  link: "unlinked" | "purchase_only" | "admission_only" | "linked" | "conflict";
  createRetryBefore: number;
  paymentFacts: { phase: "no_facts" | "pending" | "recorded"; count: number; unprocessed: number };
}
export type CheckoutRecoveryReason = "no_owned_provider_anchor" | "local_link_conflict" | "provider_unavailable"
  | "provider_scope_changed" | "session_hint_conflict" | "population_incomplete" | "multiple_original_sessions"
  | "no_match_in_population" | "session_identity_mismatch" | "session_links_mismatch" | "session_state_unknown"
  | "session_lines_incomplete" | "session_lines_mismatch" | "session_discount_mismatch" | "session_invoice_incomplete"
  | "session_invoice_mismatch" | "session_identity_incomplete";
export interface CheckoutSessionObservation {
  sessionId: string;
  status: "open" | "complete" | "expired" | "unknown";
  paymentStatus: "paid" | "unpaid" | "no_payment_required" | "unknown";
  customerId: string | null;
  subscriptionId: string | null;
  invoiceId: string | null;
  expiresAt: number;
  identity: "verified" | "mismatch" | "incomplete";
  reasons: CheckoutRecoveryReason[];
}
export interface CheckoutRecoveryInspection {
  local: CheckoutRecoveryLocal;
  observedAt: number;
  scope: ProviderScope;
  discovery: "saved_identity" | "owned_customer" | "stored_payment" | "not_performed";
  coverage: "complete" | "incomplete" | "not_performed";
  candidates: CheckoutSessionObservation[];
  resolution: "verified_original" | "no_match_in_population" | "incomplete" | "ambiguous" | "conflict" | "unavailable";
  sessionId: string | null;
  reasons: CheckoutRecoveryReason[];
}
export type CheckoutRecoveryRuntime = CommerceRuntime;

/** Read capabilities only; a recovery adapter cannot create or change Stripe objects. */
export interface CheckoutRecoveryProvider {
  scope: ProviderScope;
  retrieveSession(input: { sessionId: string }): Promise<Stripe.Checkout.Session>;
  listSessions(input: { customerId?: string; subscriptionId?: string; paymentIntentId?: string; cursor?: string }): Promise<ProviderPage<Stripe.Checkout.Session>>;
  listLines(input: { sessionId: string; cursor?: string }): Promise<ProviderPage<Stripe.LineItem>>;
  retrieveInvoice(input: { invoiceId: string }): Promise<Stripe.Invoice>;
  listInvoiceLines(input: { invoiceId: string; cursor?: string }): Promise<ProviderPage<Stripe.InvoiceLineItem>>;
}
export interface ProviderPage<T> { data: T[]; has_more: boolean }
