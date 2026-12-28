import type { ReferralRecoveryReadRows } from "@xsaas/saas-server/modules/promotion/referral-payments/recovery-read.ts";
import type { ProviderScope } from "@xsaas/saas-server/modules/billing/commerce/contracts.ts";

import type { ReferralPaymentReceipt, ReferralPaymentRecoveryScope } from "@xsaas/saas-server/modules/promotion/referral-payments/contracts.ts";


export interface ReferralPaymentRepo {
  getReceipt(input: { identity: string }): Promise<ReferralPaymentReceipt | null>;
  listReceipts(input: { enrollmentId: string }): Promise<ReferralPaymentReceipt[]>;
  /** One batch commits winning receipt CAS, provider pin and original Billing source closure; conflicts roll back all. */
  saveReceipt(input: { receipt: ReferralPaymentReceipt; expectedVersion: number | null }): Promise<boolean>;
  findAward(input: { identity: string }): Promise<{ rewardId: string } | null>;
  getProviderScope(input: { enrollmentId: string }): Promise<ProviderScope | null>;
  getRequestKey(input: { identity: string }): Promise<string>;
  listDue(input: { now: number; limit?: number }): Promise<ReferralPaymentReceipt[]>;
  postpone(input: { identity: string; now: number }): Promise<void>;
}
export interface ReferralPaymentRecoveryRepo {
  readBuyer(input: { buyerId: string }): Promise<{ id: string; verified: boolean; suspended: boolean } | null>;
  selectBuyers(input: { now: number; limit: number }): Promise<{ buyerId: string }[]>;
  recordAttempt(input: { buyerId: string; now: number }): Promise<void>;
  readProgressFacts(input: { scope: ReferralPaymentRecoveryScope; now: number }): Promise<ReferralRecoveryReadRows>;
}
