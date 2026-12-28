/** @aiPurpose Pure durable history scan identity and continuation state. */
import type { ProviderScope } from "../commerce/contracts";
export interface PaymentHistoryState {
  scope: ProviderScope; buyerId: string; customerIds: string[]; customerIndex: number; scanId: string;
  stage: "invoices" | "sessions" | "complete" | "review"; cursor: string | null; startedAt: number;
  completeThrough: number | null; reviewReason: string | null; updatedAt: number;
}
export type PaymentHistoryCheckpoint = Pick<PaymentHistoryState, "stage" | "customerIndex" | "cursor" | "completeThrough" | "reviewReason" | "updatedAt">;
export interface BillingOwnerTeam { id: string; personalOwnerId: string | null; stripeCustomerId: string | null }
