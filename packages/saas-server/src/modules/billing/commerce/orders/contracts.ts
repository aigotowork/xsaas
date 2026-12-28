/** @aiPurpose Customer-safe expected and actual monetary facts for authorized purchases. */
import type { Purchase } from "../contracts";
import type { ActualDiscount, TrustedPaymentSnapshot } from "../facts/contracts";

/** @aiPurpose Bound one authorized purchase page. @aiUsage Larger requests must use normal purchase pagination. */
export const PURCHASE_ORDER_BATCH_LIMIT = 100;

/** @aiPurpose Fixed initial checkout expectation without inventing taxes or cash. @aiUsage Null expectation means not recorded; it never means no discount. */
export interface PurchaseOrderExpected {
  currency: string;
  grossMinor: number;
  discountMinor: number;
  totalBeforeTaxMinor: number;
  couponId: string;
  promotionCodeId: string | null;
}

/** @aiPurpose One merged economic payment, including known zero amounts and cumulative reversals. @aiUsage Monetary fields remain separate and nullable; comparison applies only to the original checkout. */
export interface PurchaseOrderPayment {
  paymentId: string;
  state: TrustedPaymentSnapshot["state"];
  paidAt: number | null;
  currency: string | null;
  grossMinor: number | null;
  discountMinor: number | null;
  taxMinor: number | null;
  totalMinor: number | null;
  creditMinor: number | null;
  cashPaidMinor: number | null;
  refundedMinor: number | null;
  disputed: boolean;
  discountState: "unrecorded" | "none" | "applied" | "review";
  comparison: "unrecorded" | "match" | "mismatch" | "not_comparable";
  completeness: "complete" | "review";
  discounts: ActualDiscount[];
}

/** @aiPurpose Safe order projection without raw provider evidence or customer/actor metadata. @aiUsage Payments are distinct invoices/intents, never an inferred order lifetime total. */
export interface PurchaseOrderFacts {
  purchaseId: string;
  expected: PurchaseOrderExpected | null;
  payments: PurchaseOrderPayment[];
  completeness: "unrecorded" | "complete" | "review";
}

/** @aiPurpose Batch customer-safe projection service. @aiUsage Caller authorizes every Purchase before invoking; at most 100 distinct purchase IDs. */
export interface PurchaseOrderFactsReader {
  read(input: { purchases: readonly Purchase[] }): Promise<Map<string, PurchaseOrderFacts>>;
}
