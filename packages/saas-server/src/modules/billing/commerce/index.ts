/** @aiPurpose Native Commerce checkout, stored facts, provider intake and original-link recovery. */
export { startCheckout, getReadiness, listPurchases } from "./service";
export { processPaymentFact, recoverPaidPurchases } from "./payments";
export { createStripeCheckoutProvider, handleCommerceStripeEvent } from "./stripe";
export { stripeScope } from "./scope";
export { createTrustedPaymentReader, persistPaymentSnapshot } from "./facts/reader";
export { syncBuyerHistory } from "./facts/history";
export { getCheckoutRecovery, inspectCheckoutRecovery, recoverCheckoutLink } from "./recovery/service";
export { readCheckoutAdmission, linkOriginalCheckout } from "./links";
export type { ProviderScope, ProviderScopeConfiguration, PaymentBinding, Purchase, PurchaseSummary, CheckoutProvider, CheckoutResult, PaymentFact, ProductReadiness } from "./contracts";
export type { CommerceRuntime, StripeCommerceRuntime } from "./runtime";
export type { TrustedPaymentReader, TrustedPaymentSnapshot, TrustedPaymentHistory, TrustedPaymentEvidence, PaymentHistoryProgress } from "./facts/contracts";
export type { CheckoutRecoveryProvider, CheckoutRecoveryRuntime, CheckoutRecoveryLookup, CheckoutRecoveryLocal, CheckoutRecoveryInspection, RecoverCheckoutLinkInput, CheckoutLinkRecoveryResult } from "./recovery/contracts";
export { toPurchase } from "./purchase";
export type { PurchaseOrderFacts, PurchaseOrderPayment } from "./orders/contracts";
export { readPurchaseOrderFacts } from "./orders/runtime";
