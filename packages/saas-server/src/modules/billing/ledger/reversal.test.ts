/** @aiPurpose Pure cumulative reversal invariants, deficits and original-source limits. */
/** @aiPurpose Pure cumulative reversal invariants, deficits and original-source limits. */
import { describe, expect, test, vi } from "vitest";
import type { BucketRow, GrantRow } from "./allocation";
import { selectSourceReversal, summarizeReversal } from "./reversal";

vi.mock("server-only", () => ({}));

const NOW = 10_000;

describe("cumulative original-source reversal", () => {
  test("linear per-effect targets converge under duplicate and stale quantities", () => {
    const fixture = context();
    const first = selectSourceReversal({ ...fixture, cumulativeQuantity: 1 });
    expect(first.result).toMatchObject({ cumulativeQuantity: 1, reversed: 10, unrecovered: 0, requiresReview: false });
    const next = selectSourceReversal({ ...fixture, previous: first.result, cumulativeQuantity: 3,
      buckets: [{ ...fixture.buckets[0], available: 20, reversed: 10 }] });
    expect(next.deductions[0].amount).toBe(20);
    expect(next.result).toMatchObject({ cumulativeQuantity: 3, reversed: 30 });
    for (const cumulativeQuantity of [3, 2, 0]) {
      const stale = selectSourceReversal({ ...fixture, previous: next.result, cumulativeQuantity });
      expect(stale.deductions).toEqual([]);
      expect(stale.result).toMatchObject({ requestedQuantity: cumulativeQuantity, cumulativeQuantity: 3, reversed: 30 });
    }
  });

  test("held and consumed deficits are permanent, even if a hold later releases", () => {
    const fixture = context();
    const result = selectSourceReversal({ ...fixture, cumulativeQuantity: 2,
      buckets: [{ ...fixture.buckets[0], available: 5, held: 12, consumed: 13 }] });
    expect(result.result).toMatchObject({ reversed: 5, held: 12, consumed: 13, unrecovered: 15, requiresReview: true });
    const released = [{ ...fixture.buckets[0], available: 12, held: 0, consumed: 13, reversed: 5 }];
    expect(selectSourceReversal({ ...fixture, cumulativeQuantity: 2, previous: result.result, buckets: released }).deductions).toEqual([]);
    const full = selectSourceReversal({ ...fixture, cumulativeQuantity: 3, previous: result.result, buckets: released });
    expect(full.deductions[0].amount).toBe(10);
    expect(full.result).toMatchObject({ reversed: 15, unrecovered: 15, requiresReview: true });
  });

  test("other buckets never cover a source shortage", () => {
    const fixture = context();
    const result = selectSourceReversal({ ...fixture, cumulativeQuantity: 2,
      buckets: [{ ...fixture.buckets[0], available: 0, consumed: 30 },
        { ...fixture.buckets[0], grantId: "another-source", bucketId: "another-bucket", available: 100 }] });
    expect(result.result).toMatchObject({ reversed: 0, unrecovered: 20, requiresReview: true });
    expect(result.deductions.map((item) => item.bucket.bucketId)).toEqual([fixture.buckets[0].bucketId]);
  });

  test("expiry moves remaining availability to expired and never reverses or renews it", () => {
    const fixture = context();
    const result = selectSourceReversal({ ...fixture, cumulativeQuantity: 3,
      buckets: [{ ...fixture.buckets[0], expiresAt: NOW }] });
    expect(result.result).toMatchObject({ reversed: 0, unrecovered: 30, requiresReview: true });
    expect(result.deductions[0]).toMatchObject({ amount: 0, expired: 30 });
    expect(result.deductions[0].grant.amount).toBe(30);
    expect(result.deductions[0].bucket.expiresAt).toBe(NOW);
  });

  test("revoked grants, missing buckets and noncredit effects cannot be guessed", () => {
    const fixture = context();
    expect(selectSourceReversal({ ...fixture, cumulativeQuantity: 1,
      grants: [{ ...fixture.grants[0], revokedAt: NOW }] }).result).toMatchObject({ reversed: 0, unrecovered: 10, requiresReview: true });
    expect(selectSourceReversal({ ...fixture, cumulativeQuantity: 1, buckets: [] }).result)
      .toMatchObject({ cumulativeQuantity: 0, code: "source_incomplete", requiresReview: true });
    expect(selectSourceReversal({ ...fixture, cumulativeQuantity: 1, grants: [{ ...fixture.grants[0], kind: "feature" }] }).result)
      .toMatchObject({ cumulativeQuantity: 0, code: "unsupported_effects", requiresReview: true });
  });

  test("integer arithmetic remains exact when an intermediate product would overflow", () => {
    const fixture = context();
    const originalQuantity = Number.MAX_SAFE_INTEGER;
    const result = selectSourceReversal({ ...fixture, originalQuantity, cumulativeQuantity: originalQuantity - 1,
      previous: summarizeReversal({ originalQuantity, requestedQuantity: 0, cumulativeQuantity: 0, effects: [] }),
      grants: [{ ...fixture.grants[0], amount: originalQuantity }], buckets: [{ ...fixture.buckets[0], available: originalQuantity }] });
    expect(result.deductions[0].amount).toBe(originalQuantity - 1);
  });

  test.each([-1, 0.5, 4, Number.MAX_SAFE_INTEGER + 1])("rejects cumulative quantity %s", (cumulativeQuantity) => {
    expect(() => selectSourceReversal({ ...context(), cumulativeQuantity })).toThrow();
  });

  test("rejects a non-linear amount snapshot instead of rounding", () => {
    const fixture = context();
    expect(() => selectSourceReversal({ ...fixture, cumulativeQuantity: 1,
      grants: [{ ...fixture.grants[0], amount: 31 }] })).toThrow("nonlinear_source_amount");
  });

  test("multiple original effects retain their independent desired amounts", () => {
    const fixture = context();
    const result = selectSourceReversal({ ...fixture, cumulativeQuantity: 2,
      grants: [...fixture.grants, { ...fixture.grants[0], grantId: "second", effectId: "second", amount: 6 }],
      buckets: [...fixture.buckets, { ...fixture.buckets[0], bucketId: "second", grantId: "second", available: 6 }] });
    expect(result.result.effects.map((effect) => effect.desired)).toEqual([20, 4]);
    expect(result.result.reversed).toBe(24);
  });

  test.each(["no_grants", "missing_later_bucket", "feature", "capacity", "period_quota"] as const)(
    "%s returns review without committing an earlier complete effect or advancing the high-water", (condition) => {
      const fixture = context();
      const grants: GrantRow[] = [...fixture.grants, { ...fixture.grants[0], grantId: "second", effectId: "second", amount: 6 }];
      const buckets = [...fixture.buckets, { ...fixture.buckets[0], bucketId: "second-bucket", grantId: "second", available: 6 }];
      const previous = selectSourceReversal({ ...fixture, grants, buckets, cumulativeQuantity: 1 }).result;
      const selected = selectSourceReversal({ ...fixture, previous, cumulativeQuantity: 2,
        grants: condition === "no_grants" ? [] : condition === "missing_later_bucket" ? grants
          : [grants[0], { ...grants[1], kind: condition }],
        buckets: condition === "missing_later_bucket" ? [buckets[0]] : buckets });
      expect(selected.deductions).toEqual([]);
      expect(selected.result).toEqual({ ...previous, requestedQuantity: 2, requiresReview: true,
        code: condition === "no_grants" || condition === "missing_later_bucket" ? "source_incomplete" : "unsupported_effects" });
    });

  test.each(["held", "consumed", "expired"] as const)("a %s deficit stays on its original effect despite another funded effect/source", (shortage) => {
    const fixture = context();
    const original = { ...fixture.buckets[0], available: shortage === "expired" ? 30 : 0,
      held: shortage === "held" ? 30 : 0, consumed: shortage === "consumed" ? 30 : 0,
      expiresAt: shortage === "expired" ? NOW : fixture.buckets[0].expiresAt };
    const originalGrant = { ...fixture.grants[0], expiresAt: original.expiresAt };
    const second: GrantRow = { ...fixture.grants[0], grantId: "second", effectId: "second-effect",
      definition: { id: "second-wallet", revision: 2 }, unit: "second-credit", amount: 6 };
    const secondBucket = { ...fixture.buckets[0], bucketId: "second-bucket", balanceId: "second-balance", grantId: second.grantId,
      definition: second.definition, unit: second.unit, available: 6 };
    const decoy = { ...fixture.buckets[0], bucketId: "other-source-bucket", grantId: "other-source-grant", available: 100 };
    const selected = selectSourceReversal({ ...fixture, cumulativeQuantity: 2,
      grants: [originalGrant, second], buckets: [decoy, secondBucket, original] });
    expect(selected.result).toEqual({ originalQuantity: 3, requestedQuantity: 2, cumulativeQuantity: 2,
      reversed: 4, unrecovered: 20, held: original.held, consumed: original.consumed, requiresReview: true, effects: [
        { grantId: fixture.grants[0].grantId, effectId: fixture.grants[0].effectId,
          definition: { id: "wallet", revision: 1 }, unit: "credit", desired: 20, reversed: 0, unrecovered: 20,
          held: original.held, consumed: original.consumed },
        { grantId: second.grantId, effectId: second.effectId, definition: second.definition,
          unit: second.unit, desired: 4, reversed: 4, unrecovered: 0, held: 0, consumed: 0 },
      ] });
    expect(selected.deductions).toEqual([
      { grant: originalGrant, bucket: original, amount: 0, expired: shortage === "expired" ? 30 : 0 },
      { grant: second, bucket: secondBucket, amount: 4, expired: 0 },
    ]);
    expect(decoy.available).toBe(100);
  });
});

function context() {
  const target = { target: { workspaceId: "workspace" } };
  const grant: GrantRow = { ...target, grantId: "grant", sourceRecordId: "source", sourceKey: "effect", sourceKind: "promotion",
    sourceId: "reward", effectId: "effect", packageRef: { id: "package", revision: 1 }, kind: "credit",
    definition: { id: "wallet", revision: 1 }, unit: "credit", amount: 30, mode: "add", startsAt: NOW - 100,
    expiresAt: NOW + 100, revokedAt: null, version: 0, createdAt: NOW - 100 };
  const bucket: BucketRow = { ...target, bucketId: "bucket", balanceId: "balance", grantId: grant.grantId, kind: "credit",
    definition: { id: "wallet", revision: 1 }, unit: "credit", available: 30, held: 0, consumed: 0, expired: 0,
    reversed: 0, startsAt: grant.startsAt, expiresAt: grant.expiresAt,     revoked: false, version: 0, createdAt: NOW - 100 };
  return { originalQuantity: 3, now: NOW, grants: [grant], buckets: [bucket],
    previous: summarizeReversal({ originalQuantity: 3, requestedQuantity: 0, cumulativeQuantity: 0, effects: [] }) };
}
