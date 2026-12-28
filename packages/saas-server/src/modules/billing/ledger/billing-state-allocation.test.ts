/** @aiPurpose Model batch time boundaries, deterministic allocation and integer conservation using native selectors. */
import { describe, expect, test } from "vitest";
import { quotaLimit, selectAllocation, validateCharges, type BucketRow, type GrantRow } from "./allocation";
import type { BalanceCharge } from "./contracts";

const CREDIT: BalanceCharge = { kind: "credit", definition: { id: "billing-state.credit", revision: 1 }, unit: "operation", amount: 3 };
const QUOTA: BalanceCharge = { kind: "period_quota", definition: { id: "billing-state.quota", revision: 1 }, unit: "operation", amount: 1, period: { start: 10, end: 30 } };

describe("billing state allocation boundaries", () => {
  test.each([
    { now: 9, expected: null },
    { now: 10, expected: null },
    { now: 14, expected: null },
    { now: 15, expected: [["first", 2], ["second", 1]] },
    { now: 19, expected: [["first", 2], ["second", 1]] },
    { now: 20, expected: [["second", 3]] },
    { now: 29, expected: [["second", 3]] },
    { now: 30, expected: [["permanent", 3]] },
  ])("PB-BA-01 independent batch windows at $now", ({ now, expected }) => {
    const buckets = [
      bucket({ bucketId: "first", available: 2, startsAt: 10, expiresAt: 20 }),
      bucket({ bucketId: "second", available: 3, startsAt: 15, expiresAt: 30 }),
      bucket({ bucketId: "permanent", available: 3, startsAt: 30, expiresAt: null }),
    ];
    const original = structuredClone(buckets);
    const result = selectAllocation({ charges: [CREDIT], buckets, grants: [], now });
    expect(result?.map((item) => [item.bucket.bucketId, item.amount]) ?? null).toEqual(expected);
    expect(buckets).toEqual(original);
  });

  test.each([
    ["permanent", "late", "beta", "alpha", "older"],
    ["older", "alpha", "beta", "late", "permanent"],
    ["beta", "late", "older", "permanent", "alpha"],
  ])("PB-BA-02 expiry, age and identity order is stable for %j", (...order) => {
    const buckets = order.map((bucketId) => bucket({ bucketId, available: 1,
      expiresAt: bucketId === "permanent" ? null : bucketId === "late" ? 40 : 30,
      createdAt: bucketId === "older" ? 1 : 2 }));
    const result = selectAllocation({ charges: [{ ...CREDIT, amount: 5 }], buckets, grants: [], now: 20 });
    expect(result?.map((item) => item.bucket.bucketId)).toEqual(["older", "alpha", "beta", "late", "permanent"]);
    expect(buckets.map((item) => item.bucketId)).toEqual(order);
  });

  test.each([0, 1, 2, 3, 5, 7, 8, 9, Number.MAX_SAFE_INTEGER - 1, Number.MAX_SAFE_INTEGER])(
    "PB-BA-03 allocation conserves integer units for %s", (amount) => {
      const capacity = amount > 9 ? Number.MAX_SAFE_INTEGER : 8;
      const buckets = [bucket({ bucketId: "first", available: capacity - 2 }), bucket({ bucketId: "second", available: 2 })];
      const original = structuredClone(buckets);
      const result = selectAllocation({ charges: [{ ...CREDIT, amount }], buckets, grants: [], now: 20 });
      if (amount > capacity) {
        expect(result).toBeNull();
      } else {
        expect(result).not.toBeNull();
        expect(result?.reduce((sum, item) => sum + item.amount, 0)).toBe(amount);
        expect(new Set(result?.map((item) => item.bucket.bucketId)).size).toBe(result?.length);
        for (const item of result ?? []) {
          expect(Number.isSafeInteger(item.amount)).toBe(true);
          expect(item.amount).toBeGreaterThan(0);
          expect(item.amount).toBeLessThanOrEqual(item.bucket.available);
        }
      }
      expect(buckets).toEqual(original);
    }
  );

  test.each([
    { credit: 3, quota: 2, expected: [["credit", 3], ["quota", 2]] },
    { credit: 4, quota: 2, expected: null },
    { credit: 3, quota: 3, expected: null },
  ])("PB-BA-04 all dimensions must be fundable: credit=$credit quota=$quota", ({ credit, quota, expected }) => {
    const buckets = [bucket({ bucketId: "credit", available: 3 }), quotaBucket({ bucketId: "quota", available: 5 })];
    const original = structuredClone(buckets);
    const charges = [{ ...CREDIT, amount: credit }, { ...QUOTA, amount: quota }];
    const result = selectAllocation({ charges, buckets, grants: [grant({ amount: 2 })], now: 20 });
    expect(result?.map((item) => [item.bucket.bucketId, item.amount]) ?? null).toEqual(expected);
    expect(buckets).toEqual(original);
  });

  test.each([
    { label: "revoked", overrides: { revoked: true } },
    { label: "expired", overrides: { expiresAt: 20 } },
  ])("PB-BA-05 $label usage still counts against its original quota window", ({ overrides }) => {
    const buckets = [
      quotaBucket({ bucketId: "active", available: 5 }),
      quotaBucket({ bucketId: "used", available: 0, held: 1, consumed: 3, ...overrides }),
      quotaBucket({ bucketId: "previous-period", available: 0, consumed: 100, period: { start: 0, end: 10 } }),
    ];
    const input = { buckets, grants: [grant({ amount: 5 })], now: 20 };
    expect(selectAllocation({ ...input, charges: [QUOTA] })?.map((item) => [item.bucket.bucketId, item.amount])).toEqual([["active", 1]]);
    expect(selectAllocation({ ...input, charges: [{ ...QUOTA, amount: 2 }] })).toBeNull();
  });

  test.each([
    { label: "before grant start", now: 9, overrides: {}, expected: 0 },
    { label: "at grant start", now: 10, overrides: {}, expected: 5 },
    { label: "before grant expiry", now: 29, overrides: {}, expected: 5 },
    { label: "at grant expiry", now: 30, overrides: {}, expected: 0 },
    { label: "revoked grant", now: 20, overrides: { revokedAt: 20 }, expected: 0 },
    { label: "other definition", now: 20, overrides: { definition: { id: "other", revision: 1 } }, expected: 0 },
    { label: "other unit", now: 20, overrides: { unit: "other" }, expected: 0 },
    { label: "other period", now: 20, overrides: { period: { start: 0, end: 10 } }, expected: 0 },
  ])("PB-BA-06 quota authority excludes $label", ({ now, overrides, expected }) => {
    expect(quotaLimit({ charge: QUOTA, grants: [grant({ amount: 5, ...overrides })], now })).toBe(expected);
  });

  test.each([-1, 0.5, Number.NaN, Number.POSITIVE_INFINITY, Number.MAX_SAFE_INTEGER + 1])(
    "PB-BA-07 nonnegative safe integer guard refuses %s", (amount) => {
      expect(() => validateCharges([{ ...CREDIT, amount }])).toThrow("invalid_billing_integer");
    }
  );

  test.each([0, Number.MAX_SAFE_INTEGER])("PB-BA-07 integer endpoints accept %s", (amount) => {
    expect(() => validateCharges([{ ...CREDIT, amount }])).not.toThrow();
  });

  test.each([
    { start: -1, end: 10 },
    { start: 0, end: 0 },
    { start: 10, end: 9 },
    { start: 0, end: 1.5 },
  ])("PB-BA-08 quota windows require integer start < end: %j", (period) => {
    expect(() => validateCharges([{ ...QUOTA, period }])).toThrow("invalid_billing_integer");
  });
});

function bucket(overrides: Partial<BucketRow>): BucketRow {
  return { bucketId: "credit", target: { workspaceId: "workspace" },
    balanceId: "balance", grantId: "grant", kind: CREDIT.kind, definition: CREDIT.definition, unit: CREDIT.unit, available: 1,
    held: 0, consumed: 0, expired: 0, reversed: 0, startsAt: 0, expiresAt: 30,
    revoked: false, version: 0, createdAt: 0, ...overrides };
}

function quotaBucket(overrides: Partial<BucketRow>): BucketRow {
  return bucket({ kind: QUOTA.kind, definition: QUOTA.definition,
    period: QUOTA.period, ...overrides });
}

function grant(overrides: Partial<GrantRow>): GrantRow {
  return { grantId: "quota-grant", target: { workspaceId: "workspace" },
    sourceRecordId: "source", sourceKey: "source", sourceKind: "manual", sourceId: "source", effectId: "quota",
    packageRef: { id: "package", revision: 1 }, kind: QUOTA.kind, definition: QUOTA.definition, unit: QUOTA.unit, amount: 5, mode: "base",
    startsAt: 10, expiresAt: 30, period: { start: 10, end: 30 }, revokedAt: null, version: 0, createdAt: 0, ...overrides };
}
