/** @aiPurpose Select cumulative source deductions and commit them with receipt, balance and bucket guards. */
import "server-only";
import type { GrantEffect, GrantFromSourceInput } from "../fulfillment/contracts";
import type { ReverseFromSourceInput, ReverseFromSourceResult, SourceReversalEffect } from "../fulfillment/reversal-contracts";
import type { BillingCommand } from "./contracts";
import type { BucketRow, GrantRow } from "./allocation";
import { isSpendable } from "./allocation";
import { changeBucket, loadBalances, lockBalances } from "./balances";
import { promotionSourceRequestKey } from "./contracts";
import { canonical, requireInteger } from "./values";
import { eventIntent as eventStatement, type LedgerContext as LedgerStore, type MutationPlan } from "./execution";
import type { BillingLedgerIntent as Statement } from "@xsaas/saas-server/modules/billing/repository/index.ts";

/** @aiPurpose Select only the incremental units from original buckets. @aiUsage Supply immutable original grants, current buckets and the last committed cumulative result; deficits are accounted once, never retried against released holds. */
export function selectSourceReversal({ originalQuantity, cumulativeQuantity, previous, grants, buckets, now }: {
  originalQuantity: number;
  cumulativeQuantity: number;
  previous: ReverseFromSourceResult;
  grants: GrantRow[];
  buckets: BucketRow[];
  now: number;
}): ReversalSelection {
  requireInteger({ value: originalQuantity, minimum: 1 });
  requireInteger({ value: cumulativeQuantity });
  if (cumulativeQuantity > originalQuantity || previous.originalQuantity !== originalQuantity
    || previous.cumulativeQuantity > originalQuantity) {
    throw new Error("invalid_reversal_quantity");
  }
  if (cumulativeQuantity <= previous.cumulativeQuantity) {
    return { result: { ...previous, requestedQuantity: cumulativeQuantity }, deductions: [] };
  }
  if (grants.some((grant) => grant.kind !== "credit")) {
    return { result: { ...previous, requestedQuantity: cumulativeQuantity, requiresReview: true, code: "unsupported_effects" }, deductions: [] };
  }
  if (grants.length === 0) {
    return { result: { ...previous, requestedQuantity: cumulativeQuantity, requiresReview: true, code: "source_incomplete" }, deductions: [] };
  }
  const deductions: ReversalDeduction[] = [];
  const effects: SourceReversalEffect[] = [];
  for (const grant of grants) {
    const selected = selectGrantReversal({ grant, buckets, previous, originalQuantity, cumulativeQuantity, now });
    if (!selected) {
      return { result: { ...previous, requestedQuantity: cumulativeQuantity, requiresReview: true, code: "source_incomplete" }, deductions: [] };
    }
    effects.push(selected.effect);
    deductions.push(selected.deduction);
  }
  return { result: summarizeReversal({ originalQuantity, requestedQuantity: cumulativeQuantity,
    cumulativeQuantity, effects }), deductions };
}

/** @aiPurpose Commit a source reversal through the native ledger store. @aiUsage The fulfillment layer supplies its persisted grant recipe, initialized state key and closure statement; no caller chooses grants or buckets. */
export function reverseSourceCredits({ store, input, command, original, stateRequestKey, closure }: {
  store: LedgerStore;
  input: ReverseFromSourceInput;
  command: BillingCommand;
  original: { input: GrantFromSourceInput; effects: GrantEffect[] };
  stateRequestKey: string;
  closure: Statement;
}) {
  return store.execute<ReverseFromSourceResult>({ method: "reverseFromSource", input: { ...input, ...command }, plan: async () => {
    const state = await store.repo.readSourceState({ requestKey: stateRequestKey });
    if (!state) {
      throw new Error("missing_source_reversal_state");
    }
    const previous = JSON.parse(state.parameters) as ReverseFromSourceResult;
    const grants = await store.repo.listSourceGrants({ target: input.target, sourceId: input.source.rewardId });
    if (original.effects.some((effect) => effect.effect.kind !== "credit_grant")) {
      return reviewPlan({ previous, input, code: "unsupported_effects" });
    }
    if (grants.length !== original.effects.length || !original.effects.every((effect) => grants.some((grant) =>
      grant.sourceKey === effect.key && grant.effectId === effect.effect.id && grant.packageRef.id === effect.packageRef.id
      && grant.packageRef.revision === effect.packageRef.revision && effect.effect.kind === "credit_grant"
      && grant.kind === "credit" && grant.amount === effect.effect.amount * original.input.quantity
      && grant.definition.id === effect.effect.wallet.id && grant.definition.revision === effect.effect.wallet.revision))) {
      return reviewPlan({ previous, input, code: "source_incomplete" });
    }
    const charges = grants.map((grant) => ({ kind: "credit" as const,
      definition: { id: grant.definition.id, revision: grant.definition.revision }, unit: grant.unit, amount: 0 }));
    const snapshot = await loadBalances({ store, input: command, charges, funding: true });
    const buckets = await store.repo.listSourceBuckets({ target: input.target, sourceId: input.source.rewardId });
    const now = store.now();
    const selected = selectSourceReversal({ originalQuantity: original.input.quantity,
      cumulativeQuantity: input.cumulativeQuantity, previous, grants, buckets, now });
    if (selected.deductions.length === 0) {
      return { writes: [], result: { ok: true, value: selected.result } };
    }
    const writes: Statement[] = [{ kind: "sourceReversalState", requestKey: stateRequestKey, parameters: canonical(selected.result), previous: state.parameters }, ...lockBalances({ snapshot, input: command, charges })];
    const full = selected.result.cumulativeQuantity === original.input.quantity;
    if (full && !await store.repo.readSourceState({ requestKey: promotionSourceRequestKey({ rewardId: input.source.rewardId, phase: "revoke" }) })) {
      writes.push(closure);
    }
    for (const { grant, bucket, amount, expired } of selected.deductions) {
      writes.push({ kind: "grantRevoked", target: input.target, grantId: grant.grantId, version: grant.version, revokedAt: full ? grant.revokedAt ?? now : grant.revokedAt });
      const eventId = crypto.randomUUID();
      writes.push(eventStatement({ input: command, type: "credits.reversed", eventId, now, grantId: grant.grantId,
        sourceKey: grant.sourceKey, sourceId: input.source.rewardId, packageRef: { id: grant.packageRef.id, revision: grant.packageRef.revision },
        change: { kind: "balance", action: "reversed", definition: { id: grant.definition.id, revision: grant.definition.revision },
          unit: grant.unit, amount } }));
      writes.push(...changeBucket({ input: command, bucket, eventId, now,
        delta: { available: -amount - expired, reversed: amount, expired, revoked: full ? true : bucket.revoked } }));
    }
    return { writes, result: { ok: true, value: selected.result } };
  } });
}

function reviewPlan({ previous, input, code }: {
  previous: ReverseFromSourceResult;
  input: ReverseFromSourceInput;
  code: "unsupported_effects" | "source_incomplete";
}): MutationPlan<ReverseFromSourceResult> {
  return { writes: [], result: { ok: true, value: { ...previous, requestedQuantity: input.cumulativeQuantity, requiresReview: true, code } } };
}

/** @aiPurpose Summarize a persisted cumulative outcome. @aiUsage Start with zero quantity and no effects when initializing a reward's reversal state. */
export function summarizeReversal({ originalQuantity, requestedQuantity, cumulativeQuantity, effects }: {
  originalQuantity: number;
  requestedQuantity: number;
  cumulativeQuantity: number;
  effects: SourceReversalEffect[];
}): ReverseFromSourceResult {
  const totals = { reversed: 0, held: 0, consumed: 0, unrecovered: 0 };
  for (const effect of effects) {
    for (const key of ["reversed", "held", "consumed", "unrecovered"] as const) {
      totals[key] += effect[key];
      requireInteger({ value: totals[key] });
    }
  }
  return { originalQuantity, requestedQuantity, cumulativeQuantity, ...totals, effects, requiresReview: totals.unrecovered > 0 };
}

interface ReversalSelection {
  result: ReverseFromSourceResult;
  deductions: ReversalDeduction[];
}

interface ReversalDeduction { grant: GrantRow; bucket: BucketRow; amount: number; expired: number }

function selectGrantReversal({ grant, buckets, previous, originalQuantity, cumulativeQuantity, now }: {
  grant: GrantRow; buckets: BucketRow[]; previous: ReverseFromSourceResult;
  originalQuantity: number; cumulativeQuantity: number; now: number;
}): { effect: SourceReversalEffect; deduction: ReversalDeduction } | null {
  requireInteger({ value: grant.amount, minimum: 1 });
  if (grant.amount % originalQuantity !== 0) {
    throw new Error("nonlinear_source_amount");
  }
  const bucket = buckets.find((candidate) => candidate.grantId === grant.grantId);
  if (!bucket) {
    return null;
  }
  const prior = previous.effects.find((effect) => effect.grantId === grant.grantId);
  // Divide first: amount and quantity are safe integers, but their product may not be.
  const desired = (grant.amount / originalQuantity) * cumulativeQuantity;
  const due = desired - (prior?.desired ?? 0);
  requireInteger({ value: due });
  const amount = grant.revokedAt === null && isSpendable({ bucket, now }) ? Math.min(due, bucket.available) : 0;
  const expired = bucket.expiresAt !== null && bucket.expiresAt <= now ? bucket.available : 0;
  const effect: SourceReversalEffect = { grantId: grant.grantId, effectId: grant.effectId,
    definition: { id: grant.definition.id, revision: grant.definition.revision }, unit: grant.unit, desired,
    reversed: (prior?.reversed ?? 0) + amount, unrecovered: (prior?.unrecovered ?? 0) + due - amount,
    held: bucket.held, consumed: bucket.consumed };
  return { effect, deduction: { grant, bucket, amount, expired } };
}
