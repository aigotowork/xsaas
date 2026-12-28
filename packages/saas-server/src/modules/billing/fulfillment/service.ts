/** @aiPurpose Persist and recover immutable package fulfillment with truthful source authority. */
import "server-only";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { targetColumns, type CommerceRuntime } from "../commerce/runtime";
import { canonical, createBillingLedger } from "../ledger/index";
import { PROMOTION_SOURCE_SCOPE_KEY, promotionSourceRequestKey } from "../ledger/contracts";
import type { BillingTarget } from "../catalog/contracts";
import { selectLedgerEffects, selectManualGrant, selectSourceGrant } from "./selector";
import { PROMOTION_SYSTEM_ACTOR_ID, type Fulfillment, type FulfillmentPage, type GrantEffect, type GrantFromSourceInput, type GrantPackageInput, type GrantPreview, type GrantResult, type RetryFulfillmentInput, type RevokeGrantInput, type RevokeResult, type RevokeFromSourceInput, type RevokeFromSourceResult } from "./contracts";

const RECOVERY_BATCH_SIZE = 50;
const RETRY_DELAY_MS = 60_000;

/** @aiPurpose Preview the exact trusted promotion package effects. @aiUsage Supply fields from the durable Reward; performs no writes or staff authorization. */
export function previewGrantFromSource({ runtime, ...input }: GrantFromSourceInput & { runtime: CommerceRuntime }): GrantPreview {
  return { effects: selectSourceGrant({ input, registry: runtime.registry }) };
}

/** @aiPurpose Issue or resume a reward under its permanent source and original expiry. @aiUsage Trusted Reward dispatch only; source_canceled refuses every replay after closure. */
export async function grantFromSource({ runtime, ...input }: GrantFromSourceInput & { runtime: CommerceRuntime }): Promise<GrantResult> {
  const context = runtime;
  await bindSourceTarget({ input, runtime });
  await assertSourceOpen({ source: input.source, runtime });
  const requestKey = promotionSourceRequestKey({ rewardId: input.source.rewardId, phase: "grant" });
  let receipt = await readSourceReceipt({ requestKey, runtime });
  if (!receipt) {
    const effects = previewGrantFromSource({ ...input, runtime }).effects;
    await runtime.repo.fulfillment.saveReceipt({ target: input.target, scopeKey: PROMOTION_SOURCE_SCOPE_KEY, requestKey, parameters: canonical({ input, effects }), now: context.now });
    receipt = await readSourceReceipt({ requestKey, runtime });
  }
  const stored = receipt ? JSON.parse(receipt.parameters) as { input: GrantFromSourceInput; effects: GrantEffect[] } : null;
  if (!stored || canonical(stored.input) !== canonical(input)) {
    throw new ActionError("billing_request_conflict", "source_conflict");
  }
  const result: Fulfillment[] = [];
  for (const effect of stored.effects) {
    await assertSourceOpen({ source: input.source, runtime });
    const fulfillment = await ensureEffect({ effect, runtime });
    result.push(await executeFulfillment({ workspaceId: input.target.workspaceId, fulfillmentId: fulfillment.id,
      actorId: PROMOTION_SYSTEM_ACTOR_ID, reason: "promotion_reward", requestKey: `promotion:${Math.floor(context.now / RETRY_DELAY_MS)}`, runtime }));
  }
  await assertSourceOpen({ source: input.source, runtime });
  return { fulfillments: result };
}

/** @aiPurpose Close a reward before reversing only its original grants. @aiUsage Trusted cancellation recovery; replay completes interrupted reversal and retains held/consumed review facts. */
export async function revokeFromSource({ runtime, ...input }: RevokeFromSourceInput & { runtime: CommerceRuntime }): Promise<RevokeFromSourceResult> {
  const context = runtime;
  await bindSourceTarget({ input, runtime });
  await runtime.repo.fulfillment.saveReceipt({ target: input.target, scopeKey: PROMOTION_SOURCE_SCOPE_KEY, requestKey: promotionSourceRequestKey({ rewardId: input.source.rewardId, phase: "revoke" }), parameters: canonical(input), now: context.now });
  const [records, sourceGrants] = await Promise.all([
    runtime.repo.fulfillment.listSource({ sourceId: input.source.rewardId }),
    runtime.repo.fulfillment.listSourceGrantIds({ sourceId: input.source.rewardId, target: input.target }),
  ]);
  const ledger = createBillingLedger({ repo: runtime.repo.ledger, now: () => context.now });
  const revocations: RevokeResult[] = [];
  for (const row of records) {
    await cancelPromotionFulfillment({ record: row, runtime });
  }
  for (const grant of sourceGrants) {
    const revoked = await ledger.revokeGrant({ target: input.target, grantId: grant.grantId, actor: { kind: "system", id: PROMOTION_SYSTEM_ACTOR_ID },
      reason: "promotion_reward_revoked", correlationId: input.source.rewardId, requestKey: `promotion:revoke:${grant.grantId}` });
    if (!revoked.ok) {
      throw new ActionError(`billing_${revoked.code}`, revoked.code);
    }
    revocations.push({ ...revoked.value, requiresReview: revoked.value.held > 0 || revoked.value.consumed > 0 });
  }
  return { fulfillments: records.map((row) => ({ ...row, status: "canceled" as const })), revocations,
    requiresReview: revocations.some((item) => item.requiresReview) };
}

/** @aiPurpose Permanently stop unissued reward effects for manual review. @aiUsage Trusted partial-refund reconciliation; preserves all already issued assets. */
export async function holdFromSource({ runtime, ...input }: RevokeFromSourceInput & { runtime: CommerceRuntime }): Promise<GrantResult> {
  const context = runtime;
  await bindSourceTarget({ input, runtime });
  await runtime.repo.fulfillment.saveReceipt({ target: input.target, scopeKey: PROMOTION_SOURCE_SCOPE_KEY, requestKey: promotionSourceRequestKey({ rewardId: input.source.rewardId, phase: "hold" }), parameters: canonical(input), now: context.now });
  const rows = await runtime.repo.fulfillment.listSource({ sourceId: input.source.rewardId });
  const result: Fulfillment[] = [];
  for (const row of rows) {
    if (row.status === "succeeded" || row.status === "canceled") {
      result.push(row);
      continue;
    }
    await runtime.repo.fulfillment.changeSourceEffect({ fulfillmentId: row.id, status: "blocked", code: "source_held", now: context.now, event: {
      input: { target: input.target, actor: { kind: "system", id: PROMOTION_SYSTEM_ACTOR_ID }, requestKey: `promotion:hold:${input.source.rewardId}`,
        reason: "promotion_reward_held", correlationId: input.source.rewardId }, type: "fulfillment.blocked", eventId: `promotion:held:${row.id}`,
      now: context.now, sourceId: input.source.rewardId, sourceKey: row.effect.key, fulfillmentId: row.id,
      packageRef: row.effect.packageRef, onlyWhenPreviousChanged: true,
      change: { kind: "fulfillment", action: "blocked", effectId: row.effect.effect.id, packageRef: row.effect.packageRef, code: "source_held" },
    } });
    result.push({ ...row, status: "blocked", code: "source_held" });
  }
  return { fulfillments: result };
}

/** @aiPurpose Permanently bind reward ownership before any source mutation. @aiUsage Source grant, cancellation and reversal share this global target fence. */
export async function bindSourceTarget({ input, runtime }: { input: RevokeFromSourceInput; runtime: CommerceRuntime }): Promise<void> {
  if (input.source.kind !== "promotion" || !input.source.rewardId.trim() || !input.target.workspaceId
    || (input.target.resource && (!input.target.resource.kind || !input.target.resource.id))) {
    throw new ActionError("billing_invalid_grant", "invalid_source_grant");
  }
  const { now } = runtime;
  const requestKey = promotionSourceRequestKey({ rewardId: input.source.rewardId, phase: "owner" });
  await runtime.repo.fulfillment.saveReceipt({ target: input.target, scopeKey: PROMOTION_SOURCE_SCOPE_KEY, requestKey, parameters: canonical(input.target), now });
  const receipt = await readSourceReceipt({ requestKey, runtime });
  if (!receipt || receipt.parameters !== canonical(input.target)) {
    throw new ActionError("billing_request_conflict", "source_target_conflict");
  }
}

/** @aiPurpose Read a permanent source receipt from the primary. @aiUsage Source reversal uses the same namespace and original grant snapshot as fulfillment. */
export function readSourceReceipt({ requestKey, runtime }: { requestKey: string; runtime: CommerceRuntime }) {
  return runtime.repo.fulfillment.readReceipt({ scopeKey: PROMOTION_SOURCE_SCOPE_KEY, requestKey });
}

async function assertSourceOpen({ source, runtime }: { source: GrantFromSourceInput["source"]; runtime: CommerceRuntime }): Promise<void> {
  if (await readSourceReceipt({ requestKey: promotionSourceRequestKey({ rewardId: source.rewardId, phase: "revoke" }), runtime })) {
    throw new ActionError("billing_invalid_grant", "source_canceled");
  }
  if (await readSourceReceipt({ requestKey: promotionSourceRequestKey({ rewardId: source.rewardId, phase: "hold" }), runtime })) {
    throw new ActionError("billing_invalid_grant", "source_held");
  }
}

async function cancelPromotionFulfillment({ record, runtime }: { record: Fulfillment; runtime: CommerceRuntime }): Promise<Fulfillment> {
  const { now } = runtime;
  await runtime.repo.fulfillment.changeSourceEffect({ fulfillmentId: record.id, status: "canceled", now, event: {
    input: { target: record.effect.target, actor: { kind: "system", id: PROMOTION_SYSTEM_ACTOR_ID }, requestKey: `promotion:revoke:${record.sourceId}`,
      reason: "promotion_reward_revoked", correlationId: record.sourceId }, type: "fulfillment.canceled", eventId: `promotion:canceled:${record.id}`,
    now, sourceId: record.sourceId, sourceKey: record.effect.key, fulfillmentId: record.id,
    packageRef: record.effect.packageRef, onlyWhenPreviousChanged: true,
    change: { kind: "fulfillment", action: "canceled", effectId: record.effect.effect.id, packageRef: record.effect.packageRef, code: null },
  } });
  return { ...record, status: "canceled" };
}

export function previewGrant({ runtime, ...input }: GrantPackageInput & { runtime: CommerceRuntime }): GrantPreview {
  return { effects: selectManualGrant({ input, registry: runtime.registry }) };
}

export async function grantPackage({ runtime, ...input }: GrantPackageInput & { runtime: CommerceRuntime }): Promise<GrantResult> {
  const context = runtime;
  const preview = previewGrant({ ...input, runtime });
  await runtime.repo.fulfillment.saveReceipt({ target: input.target, requestKey: input.requestKey, parameters: canonical(input), now: context.now });
  const receipt = await runtime.repo.fulfillment.readReceipt({ scopeKey: targetColumns(input.target).scopeKey, requestKey: input.requestKey });
  if (!receipt || receipt.parameters !== canonical(input)) {
    throw new ActionError("billing_request_conflict", "request_conflict");
  }
  const result: Fulfillment[] = [];
  for (const effect of preview.effects) {
    const fulfillment = await ensureEffect({ effect, runtime });
    result.push(await executeFulfillment({ workspaceId: input.target.workspaceId, fulfillmentId: fulfillment.id, actorId: input.actorId,
      reason: input.reason, requestKey: `grant:${input.requestKey}`, runtime }));
  }
  return { fulfillments: result };
}

export async function ensureEffect({ effect, runtime }: { effect: GrantEffect; runtime: CommerceRuntime }): Promise<Fulfillment> {
  const { now } = runtime;
  const status = effect.startsAt > now ? "scheduled" : "pending";
  const row = await runtime.repo.fulfillment.ensureEffect({ effect, status, now, event: {
    input: { target: effect.target, requestKey: effect.key, actor: { kind: effect.sourceKind === "admin" ? "user" : effect.sourceKind === "promotion" ? "system" : "provider", id: effect.actorId }, reason: effect.reason, correlationId: effect.sourceId },
    type: `fulfillment.${status}`, eventId: `fulfillment:planned:${effect.key}`, now, sourceId: effect.sourceId, sourceKey: effect.key, packageRef: effect.packageRef,
    onlyWhenPreviousChanged: true, change: { kind: "fulfillment", action: status, effectId: effect.effect.id, packageRef: effect.packageRef, code: null },
  } });
  if (!row || canonical(row.effect) !== canonical(effect)) {
    throw new ActionError("billing_request_conflict", "effect_conflict");
  }
  return row;
}

export async function retryFulfillment(input: RetryFulfillmentInput & { runtime: CommerceRuntime }): Promise<Fulfillment> {
  if (!input.reason.trim() || !input.actorId || !input.requestKey) {
    throw new ActionError("billing_invalid_grant", "reason_required");
  }
  return executeFulfillment(input);
}

export async function executeFulfillment({ runtime, ...input }: RetryFulfillmentInput & { runtime: CommerceRuntime }): Promise<Fulfillment> {
  const context = runtime;
  const record = await getFulfillment({ ...input, runtime });
  if (!record) {
    throw new ActionError("billing_fulfillment_not_found", "fulfillment_not_found");
  }
  if (record.effect.sourceKind === "promotion" && await readSourceReceipt({
    requestKey: promotionSourceRequestKey({ rewardId: record.sourceId, phase: "revoke" }), runtime,
  })) {
    return cancelPromotionFulfillment({ record, runtime });
  }
  if (record.status === "succeeded" || record.status === "canceled" || record.effect.startsAt > context.now) {
    return record;
  }
  const attempt = await runtime.repo.fulfillment.beginAttempt({ fulfillmentId: record.id, requestKey: input.requestKey, actorId: input.actorId, reason: input.reason, now: context.now });
  if (!attempt || attempt.actorId !== input.actorId || attempt.reason !== input.reason) {
    throw new ActionError("billing_request_conflict", "attempt_conflict");
  }
  if (attempt.endedAt !== null) {
    return (await getFulfillment({ ...input, runtime }))!;
  }
  const claimed = await runtime.repo.fulfillment.claimEffect({ fulfillmentId: record.id, now: context.now });
  if (!claimed) {
    return (await getFulfillment({ ...input, runtime }))!;
  }
  const { status, code, grantId } = await applyFulfillment({ record, runtime });
  await runtime.repo.fulfillment.finishAttempt({ fulfillmentId: record.id, attemptId: attempt.id, status, code, grantId, nextAttemptAt: status === "retry_wait" ? context.now + RETRY_DELAY_MS : null, now: context.now, event: {
    input: { target: record.effect.target, requestKey: input.requestKey, actor: { kind: "system", id: input.actorId }, reason: input.reason, correlationId: record.id },
    type: `fulfillment.${status}`, eventId: `fulfillment:attempt:${attempt.id}:${status}`, now: context.now, sourceId: record.sourceId,
    sourceKey: record.effect.key, fulfillmentId: record.id, grantId, packageRef: record.effect.packageRef, onlyWhenPreviousChanged: true,
    change: { kind: "fulfillment", action: status, effectId: record.effect.effect.id, packageRef: record.effect.packageRef, code },
  } });
  return (await getFulfillment({ ...input, runtime }))!;
}

async function applyFulfillment({ record, runtime }: { record: Fulfillment; runtime: CommerceRuntime }): Promise<FulfillmentOutcome> {
  const context = runtime;
  try {
    const ledger = createBillingLedger({ repo: runtime.repo.ledger, now: () => context.now });
    const result = await ledger.grantSource({ target: record.effect.target, requestKey: `fulfillment:${record.id}`, sourceKey: record.effect.key,
      sourceKind: record.effect.sourceKind === "admin" ? "manual" : record.effect.sourceKind, sourceId: record.sourceId,
      actor: { kind: record.effect.sourceKind === "admin" ? "user" : record.effect.sourceKind === "promotion" ? "system" : "provider", id: record.effect.actorId },
      reason: record.effect.reason, correlationId: record.id, fulfillmentId: record.id, effects: selectLedgerEffects({ effect: record.effect, registry: context.registry }) });
    if (!result.ok) {
      return { status: "blocked", code: result.code, grantId: null };
    }
    return { status: "succeeded", code: null, grantId: result.value.grants[0]?.grantId ?? null };
  } catch (error) {
    return fulfillmentFailure({ record, error });
  }
}

export async function revokeGrant({ runtime, ...input }: RevokeGrantInput & { runtime: CommerceRuntime }): Promise<RevokeResult> {
  const { now } = runtime;
  const result = await createBillingLedger({ repo: runtime.repo.ledger, now: () => now }).revokeGrant({ ...input,
    actor: { kind: "user", id: input.actorId }, correlationId: input.grantId });
  if (!result.ok) {
    throw new ActionError(`billing_${result.code}`, result.code);
  }
  return { ...result.value, requiresReview: result.value.held > 0 || result.value.consumed > 0 };
}

export async function getFulfillment({ workspaceId, fulfillmentId, runtime }: { workspaceId: string; fulfillmentId: string; runtime: CommerceRuntime }): Promise<Fulfillment | null> {
  return runtime.repo.fulfillment.get({ workspaceId, fulfillmentId });
}

export async function listFulfillments({ workspaceId, target, status, from, until, limit = 50, cursor, runtime }: {
  workspaceId?: string; target?: BillingTarget; status?: Fulfillment["status"]; from?: number; until?: number;
  limit?: number; cursor?: string; runtime: CommerceRuntime;
}): Promise<FulfillmentPage> {
  const scope = fulfillmentListScope({ workspaceId, target, status, from, until });
  const after = fulfillmentCursor({ cursor, filter: scope.filter });
  const pageSize = Math.min(100, Math.max(1, limit));
  const rows = await runtime.repo.fulfillment.list({ workspaceId: scope.workspaceId, target, status, from, until, limit: pageSize + 1, after });
  const last = rows[pageSize - 1];
  return { items: rows.slice(0, pageSize).map(({ createdAt: __createdAt, ...row }) => row), nextCursor: rows.length > pageSize && last ? JSON.stringify({ filter: scope.filter, time: last.createdAt, id: last.id }) : null };
}

function fulfillmentListScope({ workspaceId, target, status, from, until }: {
  workspaceId?: string; target?: BillingTarget; status?: Fulfillment["status"]; from?: number; until?: number;
}) {
  const owner = target?.workspaceId ?? workspaceId;
  if (!owner) {
    throw new ActionError("billing_invalid_grant", "target_required");
  }
  return { workspaceId: owner, filter: canonical({ workspaceId: owner, target: target ?? null, status: status ?? null, from: from ?? null, until: until ?? null }) };
}

function fulfillmentCursor({ cursor, filter }: { cursor?: string; filter: string }): { time: number; id: string } | null {
  const after: { filter: string; time: number; id: string } | null = cursor ? JSON.parse(cursor) : null;
  if (after && after.filter !== filter) {
    throw new ActionError("billing_request_conflict", "cursor_scope_mismatch");
  }
  return after;
}

export async function ensureDueGrants({ target, now, runtime }: { target?: BillingTarget; now?: number; runtime: CommerceRuntime }): Promise<number> {
  const context = { ...runtime, ...(now === undefined ? {} : { now }) };
  const rows = await runtime.repo.fulfillment.listDue({ target, now: context.now, limit: RECOVERY_BATCH_SIZE });
  for (const row of rows) {
    await executeFulfillment({ workspaceId: row.workspaceId, fulfillmentId: row.id, actorId: "system:recovery", reason: "due_grant_recovery",
      requestKey: `recovery:${context.now}`, runtime: { ...runtime, now: context.now } });
  }
  return rows.length;
}

interface FulfillmentOutcome {
  status: "succeeded" | "blocked" | "retry_wait";
  code: string | null;
  grantId: string | null;
}

function fulfillmentFailure({ record, error }: { record: Fulfillment; error: unknown }): FulfillmentOutcome {
  if (record.effect.sourceKind === "promotion" && error instanceof ActionError
    && (error.message === "recipient_suspended" || error.message === "recipient_not_ready")) {
    return { status: "retry_wait", grantId: null, code: error.message };
  }
  const status = error instanceof ActionError || (error instanceof Error && error.message.startsWith("catalog_")) ? "blocked" : "retry_wait";
  return { status, grantId: null, code: error instanceof ActionError ? error.code : status === "blocked" ? "rule_missing" : "storage_unavailable" };
}
