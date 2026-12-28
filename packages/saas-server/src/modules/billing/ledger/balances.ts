/** @aiPurpose Plan optimistic balance locks and validated bucket deltas as financial intents. */
import type { BillingLedgerIntent } from "@xsaas/saas-server/modules/billing/repository/index.ts";
import type { BalanceCharge, BillingCommand } from "./contracts";
import type { BucketSnapshot as BucketRow, LedgerBalanceSnapshot, BucketDelta } from "../model/index";
import type { LedgerContext } from "./execution";
import { balanceKey } from "./allocation";
import { requireInteger } from "./values";

export function loadBalances({ store, input, charges, operationId, grantId, funding = false }: {
  store: LedgerContext; input: BillingCommand; charges: BalanceCharge[]; operationId?: string; grantId?: string; funding?: boolean;
}): Promise<LedgerBalanceSnapshot> {
  return store.repo.loadBalances({ target: input.target, charges, operationId, grantId, funding, now: store.now() });
}
export function lockBalances({ snapshot, input, charges }: { snapshot: LedgerBalanceSnapshot; input: BillingCommand; charges: BalanceCharge[] }): BillingLedgerIntent[] {
  const locked = new Set<string>();
  const writes: BillingLedgerIntent[] = [];
  for (const charge of charges) {
    const balanceId = balanceKey({ target: input.target, charge });
    if (locked.has(balanceId)) {
      continue;
    }
    locked.add(balanceId);
    const existing = snapshot.balances.find((balance) => balance.balanceId === balanceId);
    writes.push({ kind: "balanceLocked", target: input.target, charge, balanceId, version: existing?.version ?? null });
  }
  return writes;
}
export function changeBucket({ input, bucket, delta, eventId, now, operationId = null }: {
  input: BillingCommand; bucket: BucketRow; delta: BucketDelta; eventId: string; now: number; operationId?: string | null;
}): BillingLedgerIntent[] {
  for (const key of ["available", "held", "consumed", "expired", "reversed"] as const) {
    requireInteger({ value: bucket[key] + (delta[key] ?? 0) });
  }
  return [{ kind: "bucketChanged", input, bucket, delta }, ledgerStatement({ input, bucketId: bucket.bucketId, delta, eventId, now, operationId })];
}
export function ledgerStatement({ input, bucketId, delta, eventId, now, operationId = null }: {
  input: BillingCommand; bucketId: string; delta: BucketDelta; eventId: string; now: number; operationId?: string | null;
}): BillingLedgerIntent {
  return { kind: "ledgerEntry", input, bucketId, delta, eventId, now, operationId };
}
export function chargeFromBucket(bucket: BucketRow): BalanceCharge {
  return { kind: bucket.kind, definition: bucket.definition, unit: bucket.unit, amount: 0, ...(bucket.period ? { period: bucket.period } : {}) };
}
