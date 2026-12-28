/** @aiPurpose Durable discount preparation, exact verification and uncertain-write recovery. */
import "server-only";
import type { DiscountResource, DiscountResourceFailureCode, DiscountResourceResult, DiscountResourceSnapshot, DiscountResourceTerms, DiscountResourcesDependencies, DiscountResourcesService, PrepareDiscountResourceInput } from "./contracts";
import { codeFitsCoupon, discountResourceMatches, isDiscountResourceSnapshotUsable, normalizeDiscountResourceTerms } from "./policy";
import { DISCOUNT_RESOURCE_LIMITS } from "./limits";

const PROVIDER_LEASE_MS = 120_000;
const SAFE_CREATE_RETRY_MS = 23 * 60 * 60 * 1000;

type MissingResourceResolution = { kind: "create"; resource: DiscountResource }
  | { kind: "finished"; result: DiscountResourceResult<DiscountResource> };

/** @aiPurpose Compose a staff resource service from durable/provider ports. @aiUsage Supply trusted ports; authorization stays with the admin wrapper. */
export function createDiscountResourcesService({ repo, provider, now, newId }: DiscountResourcesDependencies): DiscountResourcesService {
  async function prepare({ input, importObjectId = null }: { input: PrepareDiscountResourceInput; importObjectId?: string | null }): Promise<DiscountResourceResult<DiscountResource>> {
    const terms = normalizeDiscountResourceTerms(input.terms);
    if (!terms || !validPreparationKeys({ input, importObjectId })) {
      return failure("invalid_input");
    }
    if (input.scope.provider !== provider.scope.provider || input.scope.accountId !== provider.scope.accountId || input.scope.mode !== provider.scope.mode) {
      return failure("scope_mismatch");
    }
    const previous = await repo.getByRequest({ scope: input.scope, requestKey: input.requestKey });
    const source = importObjectId === null ? "create" : "import";
    if (previous) {
      return previous.revisionId === input.revisionId && previous.specification.source === source
        && previous.specification.importObjectId === importObjectId && JSON.stringify(previous.specification.terms) === JSON.stringify(terms)
        ? success(previous) : failure("request_conflict");
    }
    const parent = terms.kind === "promotion_code" ? await prepareParentCoupon(terms) : success(null);
    if (!parent.ok) {
      return parent;
    }
    const couponId = parent.value;
    const timestamp = now();
    const operationId = newId();
    const candidate: DiscountResource = {
      operationId, accountId: input.scope.accountId, mode: input.scope.mode, requestKey: input.requestKey, revisionId: input.revisionId,
      kind: terms.kind, couponResourceId: terms.kind === "promotion_code" ? terms.couponResourceId : null,
      specification: { terms, source, importObjectId, couponId }, providerIdempotencyKey: `promotion-resource:${operationId}:create`,
      providerObjectId: importObjectId, desiredState: "enabled", status: "prepared", providerSnapshot: null, lastError: null,
      leaseToken: null, leaseUntil: null, createdAt: timestamp, updatedAt: timestamp, verifiedAt: null, firstAttemptAt: null, version: 0,
    };
    const inserted = await repo.insert({ resource: candidate });
    return inserted.requestKey === candidate.requestKey && inserted.revisionId === candidate.revisionId && JSON.stringify(inserted.specification) === JSON.stringify(candidate.specification)
      ? success(inserted) : failure("request_conflict");
  }

  async function prepareParentCoupon(terms: Extract<DiscountResourceTerms, { kind: "promotion_code" }>): Promise<DiscountResourceResult<string | null>> {
    const couponResult = await perform({ operationId: terms.couponResourceId, action: "sync" });
    if (!couponResult.ok || couponResult.value.status !== "ready" || couponResult.value.desiredState !== "enabled"
      || couponResult.value.specification.terms.kind !== "coupon") {
      return failure("coupon_not_ready");
    }
    const coupon = couponResult.value;
    const couponTerms = coupon.specification.terms;
    if (couponTerms.kind !== "coupon" || !codeFitsCoupon({ code: terms, coupon: couponTerms })) {
      return failure("invalid_input");
    }
    return success(coupon.providerObjectId);
  }

  async function finish(input: { resource: DiscountResource; patch: Partial<DiscountResource> }): Promise<DiscountResourceResult<DiscountResource>> {
    const updated: DiscountResource = { ...input.resource, ...input.patch, leaseToken: null, leaseUntil: null, updatedAt: now(), version: input.resource.version + 1 };
    if (await repo.replace({ resource: updated, expectedVersion: input.resource.version })) {
      return success(updated);
    }
    const current = await repo.get({ operationId: updated.operationId });
    return current ? success(current) : failure("not_found");
  }

  async function acquireResource({ operationId, action }: { operationId: string; action: "recover" | "sync" | "disable" }): Promise<DiscountResource | Extract<DiscountResourceResult<DiscountResource>, { ok: false }>> {
    let resource = await repo.get({ operationId });
    if (!resource) {
      return failure("not_found");
    }
    if (resource.accountId !== provider.scope.accountId || resource.mode !== provider.scope.mode) {
      return failure("scope_mismatch");
    }
    // Disable intent precedes any remote write and survives an in-flight create's stale response.
    if (action === "disable" && resource.desiredState !== "disabled") {
      const disabled: DiscountResource = { ...resource, desiredState: "disabled", status: "unknown", verifiedAt: null, updatedAt: now(), version: resource.version + 1 };
      if (!await repo.replace({ resource: disabled, expectedVersion: resource.version })) {
        return failure("busy");
      }
      resource = disabled;
    }
    if (resource.leaseUntil !== null && resource.leaseUntil > now()) {
      return failure("busy");
    }
    const leased: DiscountResource = { ...resource, status: "writing", leaseToken: newId(), leaseUntil: now() + PROVIDER_LEASE_MS, updatedAt: now(), version: resource.version + 1 };
    if (!await repo.replace({ resource: leased, expectedVersion: resource.version })) {
      return failure("busy");
    }
    return leased;
  }

  async function locateProviderResource({ resource }: { resource: DiscountResource }) {
    if (resource.providerObjectId !== null) {
      return { duplicate: false as const, snapshot: await provider.retrieve({ kind: resource.kind, objectId: resource.providerObjectId }), complete: true };
    }
    const found = await provider.find({ resource });
    if (found.items.length > 1) {
      return { duplicate: true as const };
    }
    return { duplicate: false as const, snapshot: found.items[0] ?? null, complete: found.complete };
  }

  async function prepareMissingProviderResource({ resource, action }: { resource: DiscountResource; action: "recover" | "sync" | "disable" }): Promise<MissingResourceResolution> {
    const patch = missingProviderPatch({ resource, action });
    if (patch) {
      return { kind: "finished", result: await finish({ resource, patch }) };
    }
    if (await readCouponAvailability({ resource }) !== "usable") {
      return { kind: "finished", result: await finish({ resource, patch: { status: "needs_attention", lastError: "coupon_not_ready", verifiedAt: null } }) };
    }
    let attempted = resource;
    if (resource.firstAttemptAt === null) {
      attempted = { ...resource, firstAttemptAt: now(), updatedAt: now(), version: resource.version + 1 };
      if (!await repo.replace({ resource: attempted, expectedVersion: resource.version })) {
        return { kind: "finished", result: failure("busy") };
      }
    }
    return { kind: "create", resource: attempted };
  }

  function missingProviderPatch({ resource, action }: { resource: DiscountResource; action: "recover" | "sync" | "disable" }): Partial<DiscountResource> | null {
    if (resource.specification.source === "import") {
      return { status: resource.desiredState === "disabled" ? "disabled" : "needs_attention", lastError: "not_found", verifiedAt: now() };
    }
    if (resource.desiredState === "disabled") {
      const knownAbsent = resource.firstAttemptAt === null || resource.providerObjectId !== null;
      if (knownAbsent) {
        return { status: "disabled", lastError: null, verifiedAt: now() };
      }
      return { status: "unknown", lastError: "recovery_incomplete", verifiedAt: null };
    }
    if (resource.providerObjectId !== null) {
      return { status: "needs_attention", lastError: "not_found", verifiedAt: now() };
    }
    if (action === "sync") {
      return { status: resource.firstAttemptAt === null ? "prepared" : "unknown", lastError: null, verifiedAt: null };
    }
    if (resource.firstAttemptAt !== null && now() - resource.firstAttemptAt >= SAFE_CREATE_RETRY_MS) {
      return { status: "needs_attention", lastError: "recovery_incomplete", verifiedAt: null };
    }
    return null;
  }

  async function completeProviderResource({ resource, snapshot, action }: { resource: DiscountResource; snapshot: DiscountResourceSnapshot; action: "recover" | "sync" | "disable" }): Promise<DiscountResourceResult<DiscountResource>> {
    const couponAvailability = discountResourceMatches({ resource, snapshot }) ? await readCouponAvailability({ resource }) : "mismatch";
    if (couponAvailability === "mismatch") {
      return finish({ resource, patch: { providerObjectId: snapshot.objectId, providerSnapshot: snapshot, status: "needs_attention", lastError: "rules_mismatch", verifiedAt: now() } });
    }
    resource = { ...resource, providerObjectId: snapshot.objectId };
    if (resource.desiredState === "disabled") {
      return completeDisabledResource({ resource, snapshot, action });
    }

    const usable = couponAvailability === "usable" && isDiscountResourceSnapshotUsable({ snapshot, now: now() });
    return finish({ resource, patch: { providerSnapshot: snapshot, status: usable ? "ready" : "disabled", lastError: usable ? null : "resource_disabled", verifiedAt: now() } });
  }

  async function completeDisabledResource({ resource, snapshot, action }: {
    resource: DiscountResource; snapshot: DiscountResourceSnapshot; action: "recover" | "sync" | "disable";
  }): Promise<DiscountResourceResult<DiscountResource>> {
    if (snapshot.active && action !== "sync") {
      await provider.disable({ resource });
      const current = await provider.retrieve({ kind: resource.kind, objectId: snapshot.objectId });
      if (current?.active) {
        return finish({ resource, patch: { providerSnapshot: current, status: "unknown", lastError: "recovery_incomplete", verifiedAt: null } });
      }
      snapshot = current ?? { ...snapshot, active: false };
    }
    return finish({ resource, patch: { providerSnapshot: snapshot, status: snapshot.active ? "unknown" : "disabled", lastError: snapshot.active ? "recovery_incomplete" : null, verifiedAt: now() } });
  }

  async function perform({ operationId, action }: { operationId: string; action: "recover" | "sync" | "disable" }): Promise<DiscountResourceResult<DiscountResource>> {
    const acquired = await acquireResource({ operationId, action });
    if ("ok" in acquired) {
      return acquired;
    }
    let resource = acquired;
    try {
      const lookup = await locateProviderResource({ resource });
      if (lookup.duplicate) {
        return finish({ resource, patch: { status: "needs_attention", lastError: "provider_duplicate", verifiedAt: null } });
      }
      if (!lookup.complete) {
        return finish({ resource, patch: { status: "unknown", lastError: "recovery_incomplete", verifiedAt: null } });
      }
      let snapshot = lookup.snapshot;
      if (lookup.snapshot === null) {
        const resolution = await prepareMissingProviderResource({ resource, action });
        if (resolution.kind === "finished") {
          return resolution.result;
        }
        resource = resolution.resource;
        snapshot = await provider.create({ resource });
      }
      if (snapshot === null) {
        return failure("not_found");
      }
      return await completeProviderResource({ resource, snapshot, action });
    } catch (error) {
      const lastError = providerFailure(error);
      return finish({ resource, patch: { status: lastError === "provider_rejected" || lastError === "rules_mismatch" ? "needs_attention" : "unknown", lastError, verifiedAt: null } });
    }
  }

  async function readCouponAvailability({ resource }: { resource: DiscountResource }): Promise<"usable" | "unavailable" | "mismatch"> {
    if (resource.couponResourceId === null) {
      return "usable";
    }
    const coupon = await repo.get({ operationId: resource.couponResourceId });
    if (!coupon || coupon.kind !== "coupon" || coupon.providerObjectId !== resource.specification.couponId) {
      return "mismatch";
    }
    const snapshot = await provider.retrieve({ kind: "coupon", objectId: coupon.providerObjectId! });
    if (snapshot === null || !discountResourceMatches({ resource: coupon, snapshot })) {
      return "mismatch";
    }
    return coupon.desiredState === "enabled" && isDiscountResourceSnapshotUsable({ snapshot, now: now() }) ? "usable" : "unavailable";
  }

  return {
    prepare: (input) => prepare({ input }),
    create: async (input) => {
      const prepared = await prepare({ input });
      return prepared.ok ? perform({ operationId: prepared.value.operationId, action: "recover" }) : prepared;
    },
    get: (input) => repo.get(input),
    list: (input) => repo.list(input),
    import: async ({ providerObjectId, ...input }) => {
      const prepared = await prepare({ input, importObjectId: providerObjectId });
      return prepared.ok ? perform({ operationId: prepared.value.operationId, action: "sync" }) : prepared;
    },
    sync: ({ operationId }) => perform({ operationId, action: "sync" }),
    recover: ({ operationId }) => perform({ operationId, action: "recover" }),
    disable: ({ operationId }) => perform({ operationId, action: "disable" }),
  };
}

function validPreparationKeys({ input, importObjectId }: { input: PrepareDiscountResourceInput; importObjectId: string | null }): boolean {
  return boundedKey({ value: input.requestKey, maxLength: DISCOUNT_RESOURCE_LIMITS.requestKeyLength })
    && boundedKey({ value: input.revisionId, maxLength: DISCOUNT_RESOURCE_LIMITS.revisionIdLength })
    && (importObjectId === null || (boundedKey({ value: importObjectId, maxLength: DISCOUNT_RESOURCE_LIMITS.identifierLength }) && !/\s/.test(importObjectId)));
}

function boundedKey({ value, maxLength }: { value: string; maxLength: number }): boolean {
  return typeof value === "string" && value.trim().length > 0 && value.length <= maxLength;
}

function providerFailure(error: unknown): DiscountResourceFailureCode {
  if (error && typeof error === "object" && "code" in error && error.code === "rules_mismatch") {
    return "rules_mismatch";
  }
  if (error && typeof error === "object" && "type" in error && (error.type === "StripeInvalidRequestError" || error.type === "StripePermissionError")) {
    return "provider_rejected";
  }
  return "provider_unavailable";
}

function success<T>(value: T): DiscountResourceResult<T> {
  return { ok: true, value };
}

function failure(code: DiscountResourceFailureCode): Extract<DiscountResourceResult<never>, { ok: false }> {
  return { ok: false, error: { code } };
}
