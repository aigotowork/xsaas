/** @aiPurpose Real-D1 resource request/provider uniqueness, lease CAS and filtering before pagination. */
import { env } from "cloudflare:workers";
import { describe, expect, test } from "vitest";
import { createD1DiscountResourcesRepo } from "@xsaas/saas-server/modules/promotion/repository/index.ts";
import { createDiscountResourcesService } from "@xsaas/saas-server/modules/promotion/discounts/resources/service.ts";
import type { CouponTerms, DiscountResource, DiscountResourceResult, DiscountResourceSnapshot, DiscountResourcesProvider } from "@xsaas/saas-server/modules/promotion/discounts/resources/contracts.ts";

const NOW = Date.UTC(2026, 10, 1, 10);
const terms: CouponTerms = { kind: "coupon", discount: { kind: "percent", basisPoints: 2500 },
  duration: { kind: "once" }, productIds: ["prod_fixture"], maxRedemptions: null, redeemBy: null };

describe("Stripe resource real D1 persistence", () => {
  test("racing creates share one durable request, provider key and provider mutation", async () => {
    const f = fixture();
    const results = await Promise.all(Array.from({ length: 6 }, () => f.service.create(f.command)));
    const rows = await f.store.list({ scope: f.scope });
    expect(rows.items).toHaveLength(1);
    const [row] = rows.items;
    if (!row) {
      throw new Error("resource_row_missing");
    }
    expect(f.creates).toEqual([row.providerIdempotencyKey]);
    expect(results.some((result) => result.ok && result.value.status === "ready")).toBe(true);
    const replay = value(await f.service.recover({ operationId: row.operationId }));
    expect(replay).toMatchObject({ status: "ready", providerIdempotencyKey: row.providerIdempotencyKey });
    expect(f.creates).toHaveLength(1);
  });

  test("provider uniqueness converges imports and stale lease versions cannot replace the winner", async () => {
    const f = fixture();
    const original = value(await f.service.create(f.command));
    const alias = await f.store.insert({ resource: { ...original, operationId: crypto.randomUUID(), requestKey: "another-import" } });
    expect(alias.operationId).toBe(original.operationId);
    const winner = { ...original, desiredState: "disabled" as const, status: "unknown" as const, version: original.version + 1 };
    expect(await f.store.replace({ resource: winner, expectedVersion: original.version })).toBe(true);
    expect(await f.store.replace({ resource: { ...original, status: "ready", version: winner.version }, expectedVersion: original.version })).toBe(false);
    expect(await f.store.get({ operationId: original.operationId })).toEqual(winner);
  });

  test("same-scope ready enabled Coupon filters precede every pagination limit", async () => {
    const f = fixture();
    const ready = value(await f.service.create(f.command));
    const prefix = `${ready.operationId}-`;
    for (const row of [
      { ...ready, operationId: `${prefix}00-wrong-account`, requestKey: "foreign-account", accountId: `${f.scope.accountId}_foreign` },
      { ...ready, operationId: `${prefix}01-wrong-mode`, requestKey: "foreign-mode", mode: f.scope.mode === "test" ? "live" as const : "test" as const },
      { ...ready, operationId: `${prefix}02-unknown`, requestKey: "unknown", providerObjectId: null, status: "unknown" as const },
      { ...ready, operationId: `${prefix}03-disabled`, requestKey: "disabled", providerObjectId: "coupon_disabled", desiredState: "disabled" as const },
      { ...ready, operationId: `${prefix}04-code`, requestKey: "code", providerObjectId: "promo_fixture", kind: "promotion_code" as const },
      { ...ready, operationId: `${prefix}05-ready`, requestKey: "ready-second", providerObjectId: "coupon_second" },
    ]) {
      await f.store.insert({ resource: row });
    }
    const filter = { scope: f.scope, status: "ready" as const, kind: "coupon" as const, desiredState: "enabled" as const };
    const first = await f.store.list({ ...filter, page: { limit: 1 } });
    expect(first.items.map((row) => row.operationId)).toEqual([ready.operationId]);
    expect(first.nextCursor).toBe(ready.operationId);
    const cursor = first.nextCursor;
    if (!cursor) {
      throw new Error("resource_cursor_missing");
    }
    const second = await f.store.list({ ...filter, page: { limit: 1, cursor } });
    expect(second.items.map((row) => row.operationId)).toEqual([`${prefix}05-ready`]);
    expect(second.nextCursor).toBeNull();
  });
});

function fixture() {
  const scope = { provider: "stripe", accountId: `acct_${crypto.randomUUID()}`, mode: "test" } as const;
  const store = createD1DiscountResourcesRepo({ database: env.D1_DB.withSession("first-primary") });
  const objects = new Map<string, DiscountResourceSnapshot>();
  const creates: string[] = [];
  const provider: DiscountResourcesProvider = {
    scope,
    async retrieve({ objectId }) {
      return objects.get(objectId) ?? null;
    },
    async find({ resource }) {
      return { items: [...objects.values()].filter((object) => object.operationId === resource.operationId), complete: true };
    },
    async create({ resource }) {
      expect(await store.get({ operationId: resource.operationId })).toMatchObject({ firstAttemptAt: NOW,
        providerIdempotencyKey: resource.providerIdempotencyKey, status: "writing" });
      creates.push(resource.providerIdempotencyKey);
      const snapshot: DiscountResourceSnapshot = { scope, objectId: `coupon_${resource.operationId}`, terms,
        operationId: resource.operationId, revisionId: resource.revisionId, active: true, timesRedeemed: 0 };
      objects.set(snapshot.objectId, snapshot);
      return snapshot;
    },
    async disable({ resource }) {
      const objectId = resource.providerObjectId;
      if (!objectId) {
        throw new Error("provider_object_missing");
      }
      const snapshot = objects.get(objectId);
      if (snapshot) {
        objects.set(snapshot.objectId, { ...snapshot, active: false });
      }
    },
  };
  return { scope, store, creates, service: createDiscountResourcesService({ repo: store, provider, now: () => NOW, newId: () => crypto.randomUUID() }),
    command: { scope, requestKey: "resource-request", revisionId: "fixture:1:discount", terms } };
}

function value(result: DiscountResourceResult<DiscountResource>): DiscountResource {
  expect(result.ok).toBe(true);
  if (!result.ok) {
    throw new Error(result.error.code);
  }
  return result.value;
}
