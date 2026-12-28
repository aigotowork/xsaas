/** @aiPurpose Source effect deduplication, safe revocation and audited integer adjustments. */
import "server-only";
import type { BillingCommand, CreditAdjustmentInput, GrantRecord, GrantSourceInput, SourceGrantEffect } from "./contracts";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { selectPromotionRecipientFailure } from "../fulfillment/eligibility";
import { balanceKey, grantFromRow, selectAllocation, validateCharges, type GrantRow } from "./allocation";
import { changeBucket, chargeFromBucket, ledgerStatement, loadBalances, lockBalances } from "./balances";
import { canonical, requireInteger, requireString } from "./values";
import { eventIntent as eventStatement, type LedgerContext as LedgerStore, type MutationPlan } from "./execution";
import type { BillingLedgerIntent as Statement } from "@xsaas/saas-server/modules/billing/repository/index.ts";

const MAX_SOURCE_EFFECTS = 32;

export function createGrantMethods(store: LedgerStore) {
  function grantSource(input: GrantSourceInput) {
    validateSource(input);
    return store.execute({ method: "grantSource", input, plan: () => planGrantSource({ store, input }) });
  }

  function revokeGrant(input: BillingCommand & { grantId: string }) {
    return store.execute({ method: "revokeGrant", input, plan: async (): Promise<MutationPlan<{ grantId: string; reversed: number; held: number; consumed: number }>> => {
      const grant = await store.repo.readGrant({ grantId: input.grantId, target: input.target });
      if (!grant) {
        return { writes: [], result: { ok: false, code: "not_found" } };
      }
      const grantRecord = grantFromRow(grant);
      const charges = grant.kind === "credit" || grant.kind === "period_quota" ? [chargeFromEffect(grantRecord)] : [];
      const snapshot = await loadBalances({ store, input, charges, grantId: grant.grantId });
      const bucket = snapshot.buckets.find((candidate) => candidate.grantId === grant.grantId);
      const value = { grantId: grant.grantId, reversed: bucket?.available ?? 0, held: bucket?.held ?? 0, consumed: bucket?.consumed ?? 0 };
      if (grant.revokedAt !== null) {
        return { writes: [], result: { ok: true, value: { ...value, reversed: 0 } } };
      }
      const now = store.now();
      const eventId = crypto.randomUUID();
      const writes: Statement[] = bucket ? lockBalances({ snapshot, input, charges: [chargeFromBucket(bucket)] }) : [];
      writes.push({ kind: "grantRevoked", target: input.target, grantId: grant.grantId, version: grant.version, revokedAt: now, requireUnrevoked: true });
      writes.push(eventStatement({ input, type: "grant.revoked", eventId, now, grantId: grant.grantId,
        sourceKey: grant.sourceKey, sourceId: grant.sourceId, packageRef: { id: grant.packageRef.id, revision: grant.packageRef.revision },
        change: { kind: "grant", action: "revoked", definition: { id: grant.definition.id, revision: grant.definition.revision },
          unit: grant.unit, amount: value.reversed } }));
      if (bucket) {
        writes.push(...changeBucket({ input, bucket, eventId, now, delta: { available: -bucket.available, reversed: bucket.available, revoked: true } }));
      }
      return { writes, result: { ok: true, value } };
    } });
  }

  function adjustCredits(input: CreditAdjustmentInput) {
    requireInteger({ value: Math.abs(input.amount), minimum: 1 });
    validateCharges([{ kind: "credit", definition: input.wallet, unit: input.unit, amount: Math.abs(input.amount) }]);
    if (input.expiresAt !== null) {
      requireInteger({ value: input.expiresAt });
    }
    return store.execute({ method: "adjustCredits", input, plan: async (): Promise<MutationPlan<{ amount: number }>> => {
      if (input.amount > 0) {
        const granted = await planGrantSource({ store, input: { ...input, sourceKey: `adjustment:${input.requestKey}`,
          sourceKind: "manual", sourceId: input.requestKey, effects: [{ effectId: "adjustment", packageRef: { id: "manual_adjustment", revision: 1 },
            kind: "credit", definition: input.wallet, unit: input.unit, amount: input.amount, mode: "add",
            startsAt: store.now(), expiresAt: input.expiresAt }] } });
        return { writes: granted.writes, result: granted.result.ok ? { ok: true, value: { amount: input.amount } } : granted.result };
      }
      const charges = [{ kind: "credit" as const, definition: input.wallet, unit: input.unit, amount: -input.amount }];
      const snapshot = await loadBalances({ store, input, charges });
      const allocation = selectAllocation({ charges, ...snapshot, now: store.now() });
      if (!allocation) {
        return { writes: [], result: { ok: false, code: "insufficient_balance" } };
      }
      const eventId = crypto.randomUUID();
      const now = store.now();
      const writes = lockBalances({ snapshot, input, charges });
      writes.push(eventStatement({ input, type: "credits.adjusted", eventId, now,
        change: { kind: "balance", action: "adjusted", definition: input.wallet, unit: input.unit, amount: input.amount } }));
      for (const item of allocation) {
        writes.push(...changeBucket({ input, ...item, delta: { available: -item.amount, reversed: item.amount }, eventId, now }));
      }
      return { writes, result: { ok: true, value: { amount: input.amount } } };
    } });
  }
  return { grantSource, revokeGrant, adjustCredits };
}

async function planGrantSource({ store, input }: { store: LedgerStore; input: GrantSourceInput }): Promise<MutationPlan<{ grants: GrantRecord[] }>> {
  const parameters = canonical({ target: input.target, sourceKey: input.sourceKey, sourceId: input.sourceId,
    sourceKind: input.sourceKind, fulfillmentId: input.fulfillmentId, effects: input.effects });
  if (input.sourceKind === "promotion" && !await store.repo.isSourceFundingOpen({ command: input })) {
    return { writes: [], result: { ok: false, code: "invalid_transition" } };
  }
  const source = await store.repo.readSource({ target: input.target, sourceKey: input.sourceKey });
  if (source) {
    return source.parameters !== parameters ? { writes: [], result: { ok: false, code: "source_conflict" } }
      : { writes: [], result: { ok: true, value: { grants: source.grants.map(grantFromRow) } } };
  }
  if (input.sourceKind === "promotion") {
    const refusal = selectPromotionRecipientFailure(await store.repo.readPromotionRecipient({ target: input.target }));
    if (refusal) {
      // Temporary eligibility failures must not claim the permanent grant receipt.
      throw new ActionError("billing_invalid_grant", refusal);
    }
  }
  const balanceEffects = input.effects.filter((effect) => effect.kind === "credit" || effect.kind === "period_quota");
  const snapshot = await loadBalances({ store, input, charges: balanceEffects.map(chargeFromEffect), funding: true });
  const now = store.now();
  const providerSource = input.sourceKind === "purchase" || input.sourceKind === "subscription";
  if (providerSource && !await store.repo.isSourceFundingOpen({ command: input })) {
    return { writes: [], result: { ok: false, code: "invalid_transition" } };
  }
  const sourceRecordId = crypto.randomUUID();
  const writes: Statement[] = [{ kind: "sourceRecorded", sourceRecordId, input, parameters, now }];
  if (input.sourceKind === "promotion" || providerSource) {
    writes.push({ kind: "sourceFundingFence", input });
  }
  writes.push(...lockBalances({ snapshot, input, charges: balanceEffects.map(chargeFromEffect) }));
  const grants = appendSourceGrants({ input, sourceRecordId, now, writes });
  return { writes, result: { ok: true, value: { grants } } };
}

function chargeFromEffect(effect: SourceGrantEffect) {
  return { kind: effect.kind as "credit" | "period_quota", definition: effect.definition, unit: effect.unit,
    amount: effect.amount, ...(effect.period ? { period: effect.period } : {}) };
}

function validateSource(input: GrantSourceInput): void {
  requireString(input.sourceKey);
  requireString(input.sourceId);
  if (!["purchase", "subscription", "manual", "baseline", "promotion"].includes(input.sourceKind)
    || !Array.isArray(input.effects) || input.effects.length === 0 || input.effects.length > MAX_SOURCE_EFFECTS) {
    throw new Error("invalid_billing_source");
  }
  if (input.sourceKind === "promotion" && (input.actor.kind !== "system" || !input.fulfillmentId)) {
    throw new Error("invalid_promotion_source_authority");
  }
  const keys = new Set<string>();
  for (const effect of input.effects) {
    validateSourceEffect(effect);
    const key = canonical([effect.packageRef, effect.effectId]);
    if (keys.has(key)) {
      throw new Error("duplicate_billing_effect");
    }
    keys.add(key);
  }
}

function appendSourceGrants({ input, sourceRecordId, now, writes }: {
  input: GrantSourceInput; sourceRecordId: string; now: number; writes: Statement[];
}): GrantRecord[] {
  const grants: GrantRecord[] = [];
  for (const effect of input.effects) {
    const grant: GrantRow = { ...effect, grantId: crypto.randomUUID(), target: input.target, sourceRecordId, sourceKey: input.sourceKey,
      sourceKind: input.sourceKind, sourceId: input.sourceId, revokedAt: null, version: 0, createdAt: now };
    grants.push(grantFromRow(grant));
    writes.push({ kind: "grantIssued", grant });
    const eventId = crypto.randomUUID();
    writes.push(eventStatement({ input, type: effect.kind === "credit" ? "credits.granted" : "grant.issued", eventId, now,
      grantId: grant.grantId, sourceKey: input.sourceKey, sourceId: input.sourceId, packageRef: effect.packageRef,
      fulfillmentId: input.fulfillmentId,
      change: { kind: "grant", action: "issued", definition: effect.definition, unit: effect.unit, amount: effect.amount } }));
    if (effect.kind === "credit" || effect.kind === "period_quota") {
      const bucketId = crypto.randomUUID();
      writes.push({ kind: "bucketFunded", bucket: { bucketId, target: input.target,
        balanceId: balanceKey({ target: input.target, charge: chargeFromEffect(effect) }), grantId: grant.grantId,
        kind: effect.kind, definition: effect.definition, unit: effect.unit, available: effect.amount,
        held: 0, consumed: 0, expired: 0, reversed: 0, startsAt: effect.startsAt, expiresAt: effect.expiresAt,
        ...(effect.period ? { period: effect.period } : {}), revoked: false, version: 0, createdAt: now } });
      writes.push(ledgerStatement({ input, bucketId, delta: { available: effect.amount }, eventId, now }));
    }
  }
  return grants;
}

function validateSourceEffect(effect: SourceGrantEffect): void {
  requireString(effect.effectId);
  requireString(effect.packageRef.id);
  requireString(effect.definition.id);
  requireString(effect.unit);
  requireInteger({ value: effect.packageRef.revision, minimum: 1 });
  requireInteger({ value: effect.definition.revision, minimum: 1 });
  requireInteger({ value: effect.amount, minimum: 1 });
  requireInteger({ value: effect.startsAt });
  if (effect.expiresAt !== null) {
    requireInteger({ value: effect.expiresAt, minimum: effect.startsAt + 1 });
  }
  if (!["feature", "capacity", "period_quota", "credit"].includes(effect.kind) || !["base", "add"].includes(effect.mode)) {
    throw new Error("invalid_billing_effect");
  }
  if (effect.kind === "credit" || effect.kind === "period_quota") {
    validateCharges([chargeFromEffect(effect)]);
  }
}
