/** @aiPurpose Pure business invariants for expiry ordering and combined periodic quota limits. */
import { describe, expect, test } from "vitest";
import { quotaLimit, selectAllocation, type BucketRow, type GrantRow } from "./allocation";
import type { BalanceCharge } from "./contracts";

describe("billing allocation selector", () => {
  test("uses the soonest expiry and never returns a partial allocation", () => {
    const late = bucket({ key: "late", amount: 5, expiry: 30 });
    const early = bucket({ key: "early", amount: 3, expiry: 20 });
    const charge = { kind: "credit" as const, definition: { id: "unit", revision: 1 }, unit: "unit", amount: 6 };
    expect(selectAllocation({ charges: [charge], buckets: [late, early], grants: [], now: 10 })?.map((item) => [item.bucket.bucketId, item.amount])).toEqual([["early", 3], ["late", 3]]);
    expect(selectAllocation({ charges: [{ ...charge, amount: 9 }], buckets: [late, early], grants: [], now: 10 })).toBeNull();
  });

  test("never admits scheduled, expired or revoked funds", () => {
    const revoked: BucketRow = { ...bucket({ key: "revoked", amount: 100, expiry: 30 }), revoked: true };
    const scheduled = { ...bucket({ key: "scheduled", amount: 100, expiry: 30 }), startsAt: 20 };
    const expired = bucket({ key: "expired", amount: 100, expiry: 10 });
    expect(selectAllocation({ charges: [{ kind: "credit", definition: { id: "unit", revision: 1 }, unit: "unit", amount: 1 }], buckets: [revoked, scheduled, expired], grants: [], now: 10 })).toBeNull();
  });

  test("quota uses one canonical window, max base, additive supplements, held and consumed", () => {
    const charge: BalanceCharge = { kind: "period_quota", definition: { id: "unit", revision: 1 }, unit: "unit", amount: 4, period: { start: 0, end: 30 } };
    const grants = [quotaGrant({ amount: 5, mode: "base" }), quotaGrant({ amount: 7, mode: "base" }), quotaGrant({ amount: 2, mode: "add" })];
    expect(quotaLimit({ charge, grants, now: 10 })).toBe(9);
    const funded: BucketRow = { ...bucket({ key: "quota", amount: 100, expiry: 30 }), kind: "period_quota", period: { start: 0, end: 30 }, held: 3, consumed: 3 };
    expect(selectAllocation({ charges: [charge], buckets: [funded], grants, now: 10 })).toBeNull();
    expect(selectAllocation({ charges: [{ ...charge, amount: 3 }], buckets: [funded], grants, now: 10 })?.[0]?.amount).toBe(3);
    expect(quotaLimit({ charge: { ...charge, period: { start: 30, end: 60 } }, grants, now: 10 })).toBe(0);
  });
});

function bucket({ key, amount, expiry }: { key: string; amount: number; expiry: number }): BucketRow {
  return { bucketId: key, target: { workspaceId: "workspace" },
    balanceId: "balance", grantId: "grant", kind: "credit", definition: { id: "unit", revision: 1 }, unit: "unit",
    available: amount, held: 0, consumed: 0, expired: 0, reversed: 0, startsAt: 0, expiresAt: expiry,
    revoked: false, version: 0, createdAt: 0 };
}

function quotaGrant({ amount, mode }: { amount: number; mode: "base" | "add" }): GrantRow {
  return { grantId: "grant", target: { workspaceId: "workspace" },
    sourceRecordId: "source", sourceKey: "source", sourceKind: "manual", sourceId: "source", effectId: "quota",
    packageRef: { id: "package", revision: 1 }, kind: "period_quota", definition: { id: "unit", revision: 1 },
    unit: "unit", amount, mode, startsAt: 0, expiresAt: 30, period: { start: 0, end: 30 },
    revokedAt: null, version: 0, createdAt: 0 };
}
