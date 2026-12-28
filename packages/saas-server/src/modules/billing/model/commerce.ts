/** @aiPurpose Canonical original purchase authority and immutable payment receipt values. */
import type { Purchase, PaymentFact, ProviderScope } from "../commerce/contracts";
export interface PurchaseSnapshot extends Purchase { requestPayload: string; reason: string; updatedAt: number; providerScope: ProviderScope }
export interface PaymentFactReceipt { id: string; purchaseId: string; fact: PaymentFact; processedAt: number | null }
export interface CheckoutLink { sessionId: string; url: string | null; customerId: string | null; subscriptionId: string | null; subscriptionItemId: string | null }
