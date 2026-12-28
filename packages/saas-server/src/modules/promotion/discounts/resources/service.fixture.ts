/** @aiPurpose Model durable resource rows and provider response loss without external calls. */
import { expect } from "vitest";
import { createDiscountResourcesService } from "./service";
import type { CouponTerms, DiscountResource, DiscountResourceResult, DiscountResourceSnapshot, DiscountResourcesProvider, PrepareDiscountResourceInput, PromotionCodeTerms } from "./contracts";
import type { DiscountResourcesRepo } from "@xsaas/saas-server/modules/promotion/repository/index.ts";

export const START = 1_800_000_000_000;
export const scope = { provider: "stripe", accountId: "acct_resources", mode: "test" } as const;
export const coupon: CouponTerms = { kind: "coupon", discount: { kind: "percent", basisPoints: 2500 }, duration: { kind: "once" }, productIds: ["prod_example"], maxRedemptions: null, redeemBy: null };
export const command: PrepareDiscountResourceInput = { scope, requestKey: "coupon-request", revisionId: "campaign:1:discount", terms: coupon };

/** @aiUsage Build isolated durable rows and an explicitly controlled provider; no external calls occur. */
export function fixture() {
  const rows = new Map<string, DiscountResource>();
  const remote = new Map<string, DiscountResourceSnapshot>();
  const creates: string[] = [];
  const disables: string[] = [];
  const state = { now: START, complete: true, loseCreateResponse: false, loseDisableResponse: false, failBeforeCreate: false,
    createFailure: null as unknown, beforeCreate: null as (() => Promise<void>) | null };
  let counter = 0;
  const store: DiscountResourcesRepo = {
    async insert({ resource }) {
      const previous = [...rows.values()].find((value) => value.accountId === resource.accountId && value.mode === resource.mode && value.requestKey === resource.requestKey);
      if (previous) {
        return structuredClone(previous);
      }
      rows.set(resource.operationId, structuredClone(resource));
      return structuredClone(resource);
    },
    async get({ operationId }) {
      return structuredClone(rows.get(operationId) ?? null);
    },
    async getByRequest({ scope: requested, requestKey }) {
      return structuredClone([...rows.values()].find((row) => row.accountId === requested.accountId && row.mode === requested.mode && row.requestKey === requestKey) ?? null);
    },
    async list() {
      return { items: structuredClone([...rows.values()]), nextCursor: null };
    },
    async replace({ resource, expectedVersion }) {
      if (rows.get(resource.operationId)?.version !== expectedVersion) {
        return false;
      }
      rows.set(resource.operationId, structuredClone(resource));
      return true;
    },
  };
  const provider: DiscountResourcesProvider = {
    scope,
    async retrieve({ objectId }) {
      return structuredClone(remote.get(objectId) ?? null);
    },
    async find({ resource }) {
      return { items: structuredClone([...remote.values()].filter((value) => value.operationId === resource.operationId)), complete: state.complete };
    },
    async create({ resource }) {
      const persisted = rows.get(resource.operationId)!;
      expect(persisted.firstAttemptAt).not.toBeNull();
      expect(persisted.providerIdempotencyKey).toBe(resource.providerIdempotencyKey);
      creates.push(resource.providerIdempotencyKey);
      if (state.beforeCreate) {
        await state.beforeCreate();
      }
      if (state.failBeforeCreate) {
        throw new Error("connection_lost");
      }
      if (state.createFailure !== null) {
        throw state.createFailure;
      }
      const object = snapshot(resource);
      remote.set(object.objectId, object);
      if (state.loseCreateResponse) {
        state.loseCreateResponse = false;
        throw new Error("response_lost");
      }
      return structuredClone(object);
    },
    async disable({ resource }) {
      expect(rows.get(resource.operationId)!.desiredState).toBe("disabled");
      disables.push(resource.providerObjectId!);
      const object = remote.get(resource.providerObjectId!)!;
      remote.set(object.objectId, { ...object, active: false });
      if (state.loseDisableResponse) {
        state.loseDisableResponse = false;
        throw new Error("response_lost");
      }
    },
  };
  return { rows, remote, creates, disables, state, store, provider,
    service: createDiscountResourcesService({ repo: store, provider, now: () => state.now, newId: () => `operation-${++counter}` }) };
}

/** @aiUsage Project a synthetic provider object from the persisted resource specification. */
export function snapshot(resource: DiscountResource): DiscountResourceSnapshot {
  const local = resource.specification.terms;
  let terms: DiscountResourceSnapshot["terms"];
  if (local.kind === "coupon") {
    terms = local;
  } else {
    terms = {
      kind: "promotion_code",
      code: local.code,
      customerId: local.customerId,
      expiresAt: local.expiresAt,
      maxRedemptions: local.maxRedemptions,
      firstTimeTransaction: local.firstTimeTransaction,
      minimumAmountMinor: local.minimumAmountMinor,
      minimumAmountCurrency: local.minimumAmountCurrency,
      couponId: resource.specification.couponId!,
    };
  }
  return { scope, objectId: `${resource.kind}_${resource.operationId}`, terms, active: true, timesRedeemed: 0, operationId: resource.operationId, revisionId: resource.revisionId };
}

/** @aiUsage Build constrained synthetic code terms pointing at the requested coupon resource. */
export function codeTerms(couponResourceId: string): PromotionCodeTerms {
  return { kind: "promotion_code", couponResourceId, code: "welcome-25", customerId: "cus_allowed", expiresAt: null, maxRedemptions: null,
    firstTimeTransaction: true, minimumAmountMinor: 2000, minimumAmountCurrency: "USD" };
}

/** @aiUsage Require a successful native resource result before asserting its value. */
export function unwrap<T>(result: DiscountResourceResult<T>): T {
  expect(result.ok).toBe(true);
  if (!result.ok) {
    throw new Error(result.error.code);
  }
  return result.value;
}
