/** @aiPurpose Atomic bounded reservations, extension, execution evidence and exclusive settlement. */
import "server-only";
import type { BalanceCharge, BillingCommand, CommitInput, ExtendInput, ReleaseInput, ReservationCommand, ReserveInput, UsageOperation } from "./contracts";
import { balanceKey, chargeMatches, compareBuckets, isSpendable, operationFromRow, selectAllocation, validateCharges, type BucketRow, type OperationRow } from "./allocation";
import { changeBucket, loadBalances, lockBalances } from "./balances";
import { canonical, requireInteger, requireString } from "./values";
import { eventIntent as eventStatement, type LedgerContext as LedgerStore, type MutationPlan } from "./execution";
import type { LedgerBalanceSnapshot } from "../model/index";
import type { BillingLedgerIntent as Statement } from "@xsaas/saas-server/modules/billing/repository/index.ts";

export function createUsageMethods(store: LedgerStore) {
  function reserve(input: ReserveInput) {
    return createOperation({ input, immediate: false });
  }
  function consume(input: ReserveInput) {
    return createOperation({ input, immediate: true });
  }
  function createOperation({ input, immediate }: { input: ReserveInput; immediate: boolean }) {
    validateCharges(input.charges);
    requireInteger({ value: input.upperBound });
    requireInteger({ value: input.meter.revision, minimum: 1 });
    requireString(input.meter.id);
    requireString(input.businessOperation);
    return store.execute({ method: immediate ? "consume" : "reserve", input, plan: async (): Promise<MutationPlan<UsageOperation>> => {
      const snapshot = await loadBalances({ store, input, charges: input.charges });
      const now = store.now();
      const allocation = selectAllocation({ charges: input.charges, ...snapshot, now });
      if (!allocation) {
        return failure("insufficient_balance");
      }
      const operation: OperationRow = { operationId: crypto.randomUUID(), target: input.target, requestKey: input.requestKey,
        businessOperation: input.businessOperation, meter: input.meter, initiatingActor: input.actor, correlationId: input.correlationId,
        upperBound: input.upperBound, actualUsage: immediate ? input.upperBound : null, charges: input.charges,
        settledCharges: immediate ? input.charges : [], state: immediate ? "committed" : "reserved", evidence: null,
        version: 0, createdAt: now, updatedAt: now };
      const value = operationFromRow(operation);
      const eventId = crypto.randomUUID();
      const writes = lockBalances({ snapshot, input, charges: input.charges });
      writes.push({ kind: "operationCreated", operation }, usageEvent({ input, value, eventId, now }));
      for (const item of allocation) {
        writes.push({ kind: "allocationReserved", allocationId: crypto.randomUUID(), operationId: value.operationId,
          bucketId: item.bucket.bucketId, amount: item.amount, consumed: immediate ? item.amount : 0 });
        writes.push(...changeBucket({ input, ...item, delta: { available: -item.amount,
          held: immediate ? 0 : item.amount, consumed: immediate ? item.amount : 0 }, eventId, now, operationId: value.operationId }));
      }
      return { writes, result: { ok: true, value } };
    } });
  }

  function extend(input: ExtendInput) {
    validateCharges(input.charges);
    requireInteger({ value: input.upperBound });
    return store.execute({ method: "extend", input, plan: async (): Promise<MutationPlan<UsageOperation>> => {
      const active = await readActiveOperation({ store, input });
      if (!active.ok) {
        return failure(active.code);
      }
      const { operation, original } = active;
      if (input.upperBound < original.upperBound || !sameCharges({ before: original.charges, after: input.charges, extending: true })) {
        return failure("upper_bound_exceeded");
      }
      const charges = input.charges.map((charge) => ({ ...charge,
        amount: charge.amount - (original.charges.find((before) => sameDimension({ left: before, right: charge }))?.amount ?? 0) }));
      const snapshot = await loadBalances({ store, input, charges });
      const now = store.now();
      const allocation = selectAllocation({ charges, ...snapshot, now });
      if (!allocation) {
        return failure("insufficient_balance");
      }
      const value = { ...original, upperBound: input.upperBound, charges: input.charges, updatedAt: now };
      const eventId = crypto.randomUUID();
      const writes = lockBalances({ snapshot, input, charges });
      writes.push(updateOperation({ operation, value }), usageEvent({ input, value, eventId, now, type: "usage.extended" }));
      for (const item of allocation) {
        writes.push({ kind: "allocationReserved", allocationId: crypto.randomUUID(), operationId: original.operationId, bucketId: item.bucket.bucketId, amount: item.amount, consumed: 0, extend: true });
        writes.push(...changeBucket({ input, ...item, delta: { available: -item.amount, held: item.amount }, eventId, now, operationId: original.operationId }));
      }
      return { writes, result: { ok: true, value } };
    } });
  }

  function commit(input: CommitInput) {
    validateCharges(input.charges);
    requireInteger({ value: input.actualUsage });
    requireString(input.evidence);
    return settle({ input, releasing: false });
  }
  function release(input: ReleaseInput) {
    requireString(input.certification.evidence);
    if (!["never_started", "stopped_without_billable_usage"].includes(input.certification.kind)) {
      throw new Error("invalid_billing_certification");
    }
    return settle({ input, releasing: true });
  }
  function settle({ input, releasing }: { input: CommitInput | ReleaseInput; releasing: boolean }) {
    return store.execute({ method: releasing ? "release" : "commit", input, plan: async (): Promise<MutationPlan<UsageOperation>> => {
      const active = await readActiveOperation({ store, input });
      if (!active.ok) {
        return failure(active.code);
      }
      const { operation, original } = active;
      const releaseInput = "certification" in input ? input : null;
      const commitInput = "actualUsage" in input ? input : null;
      if (releaseInput?.certification.kind === "never_started" && original.state !== "reserved") {
        return failure("invalid_transition");
      }
      if (commitInput && (commitInput.actualUsage > original.upperBound || !sameCharges({ before: original.charges, after: commitInput.charges, extending: false }))) {
        return failure("upper_bound_exceeded");
      }
      const snapshot = await loadBalances({ store, input, charges: original.charges, operationId: original.operationId });
      const held = heldAllocations(snapshot);
      const now = store.now();
      const charges = commitInput?.charges ?? [];
      const value: UsageOperation = { ...original, state: releasing ? "released" : "committed", actualUsage: commitInput?.actualUsage ?? 0,
        settledCharges: charges, evidence: releaseInput?.certification.evidence ?? commitInput?.evidence ?? null, updatedAt: now };
      const eventId = crypto.randomUUID();
      const writes = lockBalances({ snapshot, input, charges: original.charges });
      writes.push(updateOperation({ operation, value }), usageEvent({ input, value, eventId, now }));
      writes.push(...settlementWrites({ held, charges, input, eventId, now, operationId: original.operationId }));
      return { writes, result: { ok: true, value } };
    } });
  }

  function markStarted(input: ReservationCommand & { evidence: string }) {
    return mark({ input, state: "started" });
  }
  function markUnknown(input: ReservationCommand & { evidence: string }) {
    return mark({ input, state: "reconciliation_required" });
  }
  function mark({ input, state }: { input: ReservationCommand & { evidence: string }; state: "started" | "reconciliation_required" }) {
    requireString(input.evidence);
    return store.execute({ method: state, input, plan: async (): Promise<MutationPlan<UsageOperation>> => {
      const active = await readActiveOperation({ store, input });
      if (!active.ok) {
        return failure(active.code);
      }
      const { operation, original } = active;
      if (state === "started" && original.state !== "reserved") {
        return failure("invalid_transition");
      }
      const now = store.now();
      const value: UsageOperation = { ...original, state, evidence: input.evidence, updatedAt: now };
      return { writes: [updateOperation({ operation, value }), usageEvent({ input, value, eventId: crypto.randomUUID(), now })],
        result: { ok: true, value } };
    } });
  }
  return { reserve, consume, extend, commit, release, markStarted, markUnknown };
}

async function readActiveOperation({ store, input }: { store: LedgerStore; input: ReservationCommand }): Promise<ActiveOperation> {
  const operation = await store.repo.readOperation({ operationId: input.operationId, target: input.target });
  if (!operation) {
    return { ok: false, code: "not_found" };
  }
  const original = operationFromRow(operation);
  return isTerminal(original) ? { ok: false, code: "terminal_operation" } : { ok: true, operation, original };
}

function updateOperation({ operation, value }: { operation: OperationRow; value: UsageOperation }): Statement {
  return { kind: "operationChanged", value, version: operation.version };
}

function usageEvent({ input, value, eventId, now, type = `usage.${value.state}` }: {
  input: BillingCommand; value: UsageOperation; eventId: string; now: number; type?: string;
}): Statement {
  return eventStatement({ input, type, eventId, now, operationId: value.operationId, meter: value.meter,
    change: { kind: "usage", state: value.state, upperBound: value.upperBound, actualUsage: value.actualUsage,
      charges: value.state === "committed" ? value.settledCharges : value.charges } });
}

function sameCharges({ before, after, extending }: { before: BalanceCharge[]; after: BalanceCharge[]; extending: boolean }): boolean {
  if (extending && before.length !== after.length) {
    return false;
  }
  return after.every((charge) => {
    const original = before.find((candidate) => sameDimension({ left: candidate, right: charge }));
    return original !== undefined && (extending ? charge.amount >= original.amount : charge.amount <= original.amount);
  });
}

function sameDimension({ left, right }: { left: BalanceCharge; right: BalanceCharge }): boolean {
  return canonical({ ...left, amount: 0 }) === canonical({ ...right, amount: 0 });
}

function isTerminal(operation: UsageOperation): boolean {
  return operation.state === "committed" || operation.state === "released";
}

function settlementDelta({ bucket, amount, consumed, now }: { bucket: BucketRow; amount: number; consumed: number; now: number }) {
  const unused = amount - consumed;
  const spendable = isSpendable({ bucket, now });
  const expiredAvailable = !spendable && !bucket.revoked && bucket.startsAt <= now ? bucket.available : 0;
  return { available: (spendable ? unused : 0) - expiredAvailable, held: -amount, consumed,
    expired: expiredAvailable + (!spendable && !bucket.revoked ? unused : 0), reversed: bucket.revoked ? unused : 0 };
}

function failure(code: "not_found" | "terminal_operation" | "invalid_transition" | "upper_bound_exceeded" | "insufficient_balance"): MutationPlan<UsageOperation> {
  return { writes: [], result: { ok: false, code } };
}

type ActiveOperation = { ok: true; operation: OperationRow; original: UsageOperation }
  | { ok: false; code: "not_found" | "terminal_operation" };

function heldAllocations(snapshot: LedgerBalanceSnapshot) {
  const allocations = snapshot.allocations;
  return allocations.map((allocation) => {
    const bucket = snapshot.buckets.find((candidate) => candidate.bucketId === allocation.bucketId);
    if (!bucket) {
      throw new Error("billing_allocation_bucket_missing");
    }
    return { ...allocation, bucket };
  }).sort((left, right) => compareBuckets(left.bucket, right.bucket));
}

function settlementWrites({ held, charges, input, eventId, now, operationId }: {
  held: ReturnType<typeof heldAllocations>; charges: BalanceCharge[]; input: CommitInput | ReleaseInput;
  eventId: string; now: number; operationId: string;
}): Statement[] {
  const writes: Statement[] = [];
  const remaining = new Map(charges.map((charge) => [balanceKey({ target: input.target, charge }), charge.amount]));
  for (const allocation of held) {
    const charge = charges.find((candidate) => chargeMatches({ charge: candidate, bucket: allocation.bucket }));
    const key = charge ? balanceKey({ target: input.target, charge }) : "";
    const consumed = Math.min(allocation.amount, remaining.get(key) ?? 0);
    remaining.set(key, (remaining.get(key) ?? 0) - consumed);
    const bucket = allocation.bucket;
    writes.push(...changeBucket({ input, bucket, delta: settlementDelta({ bucket, amount: allocation.amount, consumed, now }),
      eventId, now, operationId }));
    writes.push({ kind: "allocationSettled", consumed, operationId, bucketId: bucket.bucketId });
  }
  if ([...remaining.values()].some((amount) => amount !== 0)) {
    throw new Error("billing_settlement_allocation_mismatch");
  }
  return writes;
}
