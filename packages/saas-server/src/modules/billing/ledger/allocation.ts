/** @aiPurpose Pure integer allocation and the persisted billing row/domain mappings. */
/** @aiPurpose Pure integer allocation and the persisted billing row/domain mappings. */
import type { GrantSnapshot as GrantRow, BucketSnapshot as BucketRow, OperationSnapshot as OperationRow } from "../model/index";
import type { BalanceCharge, BucketRecord, GrantRecord, UsageOperation } from "./contracts";
import { combineGrantAmounts } from "@xsaas/saas-server/modules/billing/catalog/amounts.ts";
import { canonical, requireInteger, requireString, targetKey } from "./values";

const MAX_BALANCE_CHARGES = 32;

/** Select every required allocation or decline without returning partial debits. */
export function selectAllocation({ charges, buckets, grants, now }: {
  charges: BalanceCharge[];
  buckets: BucketRow[];
  grants: GrantRow[];
  now: number;
}): Allocation[] | null {
  const selected: Allocation[] = [];
  for (const charge of charges) {
    const allocation = allocateCharge({ charge, buckets, grants, now });
    if (!allocation) {
      return null;
    }
    selected.push(...allocation);
  }
  return selected;
}

function allocateCharge({ charge, buckets, grants, now }: {
  charge: BalanceCharge; buckets: BucketRow[]; grants: GrantRow[]; now: number;
}): Allocation[] | null {
  const matching = buckets.filter((bucket) => chargeMatches({ charge, bucket }));
  if (charge.kind === "period_quota") {
    const used = matching.reduce((total, bucket) => total + bucket.held + bucket.consumed, 0);
    if (charge.amount > quotaLimit({ charge, grants, now }) - used) {
      return null;
    }
  }
  const eligible = matching.filter((bucket) => isSpendable({ bucket, now })).sort(compareBuckets);
  const selected: Allocation[] = [];
  let remaining = charge.amount;
  for (const bucket of eligible) {
    const amount = Math.min(remaining, bucket.available);
    if (amount > 0) {
      selected.push({ bucket, amount });
      remaining -= amount;
    }
    if (remaining === 0) {
      break;
    }
  }
  return remaining === 0 ? selected : null;
}

export function quotaLimit({ charge, grants, now }: { charge: BalanceCharge; grants: GrantRow[]; now: number }): number {
  const effects: { mode: "base" | "add"; amount: number }[] = [];
  for (const grant of grants) {
    if (grant.kind !== "period_quota" || grant.definition.id !== charge.definition.id || grant.unit !== charge.unit
      || grant.period?.start !== charge.period?.start || grant.period?.end !== charge.period?.end
      || grant.revokedAt !== null || grant.startsAt > now || (grant.expiresAt !== null && grant.expiresAt <= now)) {
      continue;
    }
    effects.push({ mode: grant.mode, amount: grant.amount });
  }
  return combineGrantAmounts({ effects });
}

export function isSpendable({ bucket, now }: { bucket: BucketRow; now: number }): boolean {
  return !bucket.revoked && bucket.startsAt <= now && (bucket.expiresAt === null || bucket.expiresAt > now)
    && (bucket.period === undefined || bucket.period?.end > now)
    && (bucket.period === undefined || bucket.period?.start <= now);
}

export function chargeMatches({ charge, bucket }: { charge: BalanceCharge; bucket: BucketRow }): boolean {
  return bucket.kind === charge.kind && bucket.definition.id === charge.definition.id && bucket.unit === charge.unit
    && bucket.period?.start === charge.period?.start && bucket.period?.end === charge.period?.end;
}

export function compareBuckets(left: BucketRow, right: BucketRow): number {
  return (left.expiresAt ?? Number.MAX_SAFE_INTEGER) - (right.expiresAt ?? Number.MAX_SAFE_INTEGER)
    || left.createdAt - right.createdAt || left.bucketId.localeCompare(right.bucketId);
}

export function balanceKey({ target, charge }: { target: Parameters<typeof targetKey>[0]; charge: BalanceCharge }): string {
  return canonical([targetKey(target), charge.kind, charge.definition.id, charge.unit, charge.period ?? null]);
}

export function validateCharges(charges: BalanceCharge[]): void {
  if (!Array.isArray(charges) || charges.length > MAX_BALANCE_CHARGES) {
    throw new Error("invalid_billing_charges");
  }
  const keys = new Set<string>();
  for (const charge of charges) {
    requireInteger({ value: charge.amount });
    requireInteger({ value: charge.definition.revision, minimum: 1 });
    requireString(charge.definition.id);
    requireString(charge.unit);
    if (charge.kind === "period_quota") {
      if (!charge.period) {
        throw new Error("billing_quota_period_required");
      }
      requireInteger({ value: charge.period.start });
      requireInteger({ value: charge.period.end, minimum: charge.period.start + 1 });
    } else if (charge.kind !== "credit" || charge.period) {
      throw new Error("invalid_billing_charge_kind");
    }
    const key = canonical([charge.kind, charge.definition.id, charge.unit, charge.period ?? null]);
    if (keys.has(key)) {
      throw new Error("duplicate_billing_charge");
    }
    keys.add(key);
  }
}

export function operationFromRow({ version: __version, ...operation }: OperationRow): UsageOperation {
  return operation;
}
export function grantFromRow({ version: __version, createdAt: __created, sourceRecordId: __source, ...grant }: GrantRow): GrantRecord {
  return grant;
}
export function bucketFromRow({ version: __version, createdAt: __created, balanceId: __balance, target: __target, ...bucket }: BucketRow): BucketRecord {
  return bucket;
}
export type { GrantSnapshot as GrantRow, BucketSnapshot as BucketRow, OperationSnapshot as OperationRow } from "../model/index";
interface Allocation { bucket: BucketRow; amount: number }
