/** @aiPurpose Share native recovery selection and scoped read-only projection across D1 and local verification adapters. */
import type { PaymentHistoryCoverage } from "@xsaas/saas-server/modules/billing/commerce/facts/contracts.ts";
import type { ReferralPaymentRecoveryProgress, ReferralPaymentRecoveryScope } from "./contracts";

/** @aiPurpose Keep the existing sweep budget in one native home. @aiUsage Scope observation never filters buyers before this global limit. */
export const MAX_BUYERS_PER_RECOVERY = 5;

export function validateReferralRecoveryInput({ now, limit }: { now: number; limit: number }): void {
  if (!integer(now) || !integer(limit) || limit < 1 || limit > MAX_BUYERS_PER_RECOVERY) {
    throw new Error("promotion_rebate_invalid_recovery_input");
  }
}

const EMPTY_HISTORY: PaymentHistoryCoverage = { progress: null, scanId: null, cutoff: null, updatedAt: null,
  phase: null, customersCompleted: 0, customerCount: 0 };

/** @aiPurpose Validate internal transport rows before projection without exposing an accidental domain API. @aiUsage All named populations must exist; malformed transports fail rather than authorizing a recovery. */
export function decodeReferralRecoveryReadRows(value: unknown): ReferralRecoveryReadRows {
  const rows = object(value);
  function read(key: keyof ReferralRecoveryReadRows): RecoveryReadRow[] {
    requireObservation(Array.isArray(rows[key]));
    return (rows[key] as unknown[]).map(object);
  }
  return { users: read("users"), workspaces: read("workspaces"), enrollments: read("enrollments"), pins: read("pins"),
    histories: read("histories"), snapshots: read("snapshots"), referralPayments: read("referralPayments"),
    rewards: read("rewards"), attempts: read("attempts"), selection: read("selection") };
}

/** @aiPurpose Decode a scoped native observation without claiming historical execution or funding success. @aiUsage Invalid or ambiguous ownership fails closed; stored due is never reconstructed from receipt timestamps. */
export function projectReferralRecoveryProgress({ scope, now, rows }: {
  scope: ReferralPaymentRecoveryScope; now: number; rows: ReferralRecoveryReadRows;
}): ReferralPaymentRecoveryProgress {
  const progress: ReferralPaymentRecoveryProgress = { scope: { ...scope }, asOf: now, action: "unavailable", selected: false,
    reason: "invalid_or_ambiguous_observation", recoverAt: null, lastAttemptAt: null, lastOutcome: "unknown",
    history: { ...EMPTY_HISTORY }, receipt: null, observations: [], reward: null };
  try {
    assertScopeObservation({ scope, now, rows });
    progress.history = readHistoryCoverage({ scope, rows: rows.histories });
    progress.observations = readPaymentObservations({ scope, rows: rows.snapshots });
    readReceiptProgress({ scope, rows, progress });
    if (rows.attempts.length) {
      requireObservation(rows.attempts[0].buyerUserId === scope.buyerUserId && integer(rows.attempts[0].lastAttemptAt));
      progress.lastAttemptAt = rows.attempts[0].lastAttemptAt;
    }
    const selection = rows.selection[0];
    requireObservation([0, 1].includes(selection.ready as number) && [0, 1].includes(selection.selected as number));
    progress.selected = Boolean(selection.selected);
    progress.action = selection.ready ? "ready" : progress.recoverAt !== null && progress.recoverAt > now ? "not_due" : "none";
    progress.reason = progress.receipt?.reviewCode ?? null;
    return progress;
  } catch {
    return { scope: { ...scope }, asOf: now, action: "unavailable", selected: false, reason: "invalid_or_ambiguous_observation",
      recoverAt: null, lastAttemptAt: null, lastOutcome: "unknown", history: { ...EMPTY_HISTORY }, receipt: null, observations: [], reward: null };
  }
}

/** @aiPurpose Consume only a fresh native action opportunity after failed or lost dispatches. @aiUsage Caller retains its existing attempt budget; unchanged observations never authorize immediate repeated requests. */
export function shouldDispatchReferralRecovery({ progress, previous }: {
  progress: ReferralPaymentRecoveryProgress; previous?: ReferralPaymentRecoveryProgress;
}): boolean {
  if (progress.action !== "ready" || !progress.selected) {
    return false;
  }
  if (!previous) {
    return true;
  }
  return JSON.stringify(opportunity(progress)) !== JSON.stringify(opportunity(previous));
}

function assertScopeObservation({ scope, now, rows }: { scope: ReferralPaymentRecoveryScope; now: number; rows: ReferralRecoveryReadRows }) {
  assertRecoveryScope({ scope, now });
  requireObservation(rows.users.length === 2 && rows.workspaces.length === 2);
  requireObservation(rows.users.some((row) => row.id === scope.buyerUserId) && rows.users.some((row) => row.id === scope.referrerUserId));
  requireObservation(rows.workspaces.some((row) => row.id === scope.buyerWorkspaceId && row.personalOwnerId === scope.buyerUserId)
    && rows.workspaces.some((row) => row.id === scope.referrerWorkspaceId && row.personalOwnerId === scope.referrerUserId));
  const enrollment = one(rows.enrollments);
  requireObservation(enrollment.enrollmentId === scope.enrollmentId && enrollment.userId === scope.buyerUserId
    && enrollment.campaignId === scope.campaignId && enrollment.campaignRevision === scope.campaignRevision
    && enrollment.ruleKey === scope.ruleKey && enrollment.sourceKind === "payment"
    && enrollment.targetUserId === scope.referrerUserId && enrollment.workspaceId === scope.referrerWorkspaceId);
  requireObservation(rows.pins.length <= 1);
  if (rows.pins.length) {
    const pin = object(rows.pins[0].providerScope);
    requireObservation(rows.pins[0].enrollmentId === scope.enrollmentId && provider({ value: pin, scope }));
  }
  requireObservation(rows.referralPayments.every((row) => row.enrollmentId === scope.enrollmentId && row.buyerUserId === scope.buyerUserId));
  requireObservation(rows.snapshots.every((row) => providerRow({ value: row, scope }) && row.buyerId === scope.buyerUserId));
  requireObservation(rows.histories.length <= 1 && rows.attempts.length <= 1 && rows.selection.length === 1);
}

function assertRecoveryScope({ scope, now }: { scope: ReferralPaymentRecoveryScope; now: number }): void {
  requireObservation(integer(now) && Object.entries(scope).every(([key, value]) => key === "campaignRevision"
    ? integer(value) && Number(value) > 0 : typeof value === "string" && value.length > 0));
  requireObservation(scope.provider === "stripe" && ["test", "live"].includes(scope.mode));
  const identity = array(scope.canonicalPaymentId);
  requireObservation(identity.length === 5 && identity.every((value) => typeof value === "string" && value.length > 0)
    && identity[0] === scope.provider && identity[1] === scope.accountId && identity[2] === scope.mode);
  requireObservation(scope.buyerUserId !== scope.referrerUserId && scope.buyerWorkspaceId !== scope.referrerWorkspaceId);
}

function readHistoryCoverage({ scope, rows }: { scope: ReferralPaymentRecoveryScope; rows: readonly RecoveryReadRow[] }): PaymentHistoryCoverage {
  if (rows.length) {
    const history = rows[0];
    requireObservation(providerRow({ value: history, scope }) && history.buyerId === scope.buyerUserId);
    const customers = array(history.customerIds);
    requireObservation(customers.every((value) => typeof value === "string" && value.length > 0) && integer(history.customerIndex)
      && Number(history.customerIndex) <= customers.length && integer(history.startedAt) && integer(history.updatedAt)
      && ["invoices", "sessions", "complete", "review"].includes(String(history.stage)) && typeof history.scanId === "string" && history.scanId.length > 0
      && (history.completeThrough === null || integer(history.completeThrough))
      && (history.reviewReason === null || typeof history.reviewReason === "string"));
    return { progress: { status: history.stage === "complete" ? "complete" : history.stage === "review" ? "review" : "scanning",
      completeThrough: history.completeThrough, reviewReason: history.reviewReason },
    scanId: history.scanId, cutoff: history.startedAt, updatedAt: history.updatedAt,
    phase: history.stage as PaymentHistoryCoverage["phase"], customersCompleted: history.customerIndex, customerCount: customers.length };
  }
  return { ...EMPTY_HISTORY };
}

function readPaymentObservations({ scope, rows }: { scope: ReferralPaymentRecoveryScope; rows: readonly RecoveryReadRow[] }) {
  const observations: ReferralPaymentRecoveryProgress["observations"] = [];
  const selectedSnapshots = rows.filter((row) => row.paymentId === scope.canonicalPaymentId);
  requireObservation(selectedSnapshots.length > 0);
  for (const row of selectedSnapshots) {
    const snapshot = object(row.snapshot);
    requireObservation(providerRow({ value: row, scope }) && provider({ value: snapshot, scope })
      && row.buyerId === scope.buyerUserId && snapshot.buyerId === scope.buyerUserId
      && row.workspaceId === scope.buyerWorkspaceId && object(snapshot.target).workspaceId === scope.buyerWorkspaceId
      && snapshot.paymentId === scope.canonicalPaymentId && row.eventId === snapshot.eventId
      && integer(row.observedAt) && row.observedAt === snapshot.observedAt && typeof row.eventId === "string" && row.eventId.length > 0);
    observations.push({ eventId: row.eventId, observedAt: row.observedAt });
  }
  observations.sort((left, right) => left.observedAt - right.observedAt || left.eventId.localeCompare(right.eventId));
  return observations;
}

function readReceiptProgress({ scope, rows, progress }: { scope: ReferralPaymentRecoveryScope; rows: ReferralRecoveryReadRows; progress: ReferralPaymentRecoveryProgress }) {
  const receipts = rows.referralPayments.filter((row) => row.canonicalPaymentId === scope.canonicalPaymentId);
  requireObservation(receipts.length <= 1);
  if (receipts.length) {
    const row = receipts[0];
    const receipt = object(row.receipt);
    const frozen = object(receipt.enrollment);
    const decision = object(receipt.decision);
    assertReceiptOwnership({ scope, row, receipt, frozen });
    // Provider pinning begins with the first original award.
    requireObservation((receipt.originalAward === null || rows.pins.length === 1) && typeof row.identity === "string" && row.identity.length > 0
      && integer(row.version) && row.version > 0 && row.version === receipt.version
      && integer(row.updatedAt) && row.updatedAt === receipt.updatedAt && (row.recoverAt === null || integer(row.recoverAt))
      && ["waiting", "eligible", "review", "ineligible"].includes(String(decision.status)));
    progress.recoverAt = row.recoverAt;
    progress.receipt = { identity: row.identity, version: row.version, updatedAt: row.updatedAt,
      decision: decision.status as NonNullable<ReferralPaymentRecoveryProgress["receipt"]>["decision"],
      reviewCode: decision.status === "review" && typeof decision.code === "string" ? decision.code : null };
    if (receipt.rewardId !== null) {
      progress.reward = readRewardProgress({ scope, rows, receipt });
    }
  }
}

function readRewardProgress({ scope, rows, receipt }: {
  scope: ReferralPaymentRecoveryScope; rows: ReferralRecoveryReadRows; receipt: RecoveryReadRow;
}): NonNullable<ReferralPaymentRecoveryProgress["reward"]> {
  const reward = one(rows.rewards.filter((item) => item.rewardId === receipt.rewardId));
  requireObservation(reward.campaignId === scope.campaignId && reward.campaignRevision === scope.campaignRevision
    && reward.ruleKey === scope.ruleKey && reward.sourceId === scope.canonicalPaymentId && reward.sourceKind === "payment"
    && reward.targetUserId === scope.referrerUserId && reward.workspaceId === scope.referrerWorkspaceId
    && integer(reward.startsAt) && integer(reward.nextAttemptAt) && typeof reward.rewardId === "string" && typeof reward.status === "string");
  return { rewardId: reward.rewardId, status: reward.status, startsAt: reward.startsAt, nextAttemptAt: reward.nextAttemptAt };
}

function assertReceiptOwnership({ scope, row, receipt, frozen }: {
  scope: ReferralPaymentRecoveryScope; row: RecoveryReadRow; receipt: RecoveryReadRow; frozen: RecoveryReadRow;
}) {
    requireObservation(row.enrollmentId === scope.enrollmentId && row.buyerUserId === scope.buyerUserId
      && receipt.canonicalPaymentId === scope.canonicalPaymentId && receipt.identity === row.identity
      && frozen.enrollmentId === scope.enrollmentId && frozen.buyerUserId === scope.buyerUserId
      && frozen.buyerWorkspaceId === scope.buyerWorkspaceId && frozen.campaignId === scope.campaignId
      && frozen.campaignRevision === scope.campaignRevision && frozen.ruleKey === scope.ruleKey
      && object(frozen.target).userId === scope.referrerUserId && object(frozen.target).workspaceId === scope.referrerWorkspaceId
      && provider({ value: object(frozen.providerScope), scope }));
}

function opportunity(progress: ReferralPaymentRecoveryProgress) {
  return { scope: progress.scope, selected: progress.selected, recoverAt: progress.recoverAt,
    history: progress.history, receipt: progress.receipt, observations: progress.observations };
}

function integer(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function requireObservation(value: boolean): asserts value {
  if (!value) {
    throw new Error("promotion_recovery_observation_invalid");
  }
}

function object(value: unknown): RecoveryReadRow {
  const decoded: unknown = typeof value === "string" ? JSON.parse(value) : value;
  requireObservation(decoded !== null && typeof decoded === "object" && !Array.isArray(decoded));
  return decoded as RecoveryReadRow;
}

function array(value: unknown): unknown[] {
  const decoded: unknown = typeof value === "string" ? JSON.parse(value) : value;
  requireObservation(Array.isArray(decoded));
  return decoded;
}

function one(rows: readonly RecoveryReadRow[]): RecoveryReadRow {
  requireObservation(rows.length === 1);
  return rows[0];
}

function provider({ value, scope }: { value: RecoveryReadRow; scope: ReferralPaymentRecoveryScope }): boolean {
  return value.provider === scope.provider && value.accountId === scope.accountId && value.mode === scope.mode;
}

function providerRow({ value, scope }: { value: RecoveryReadRow; scope: ReferralPaymentRecoveryScope }): boolean {
  return value.provider === scope.provider && value.accountId === scope.accountId && value.providerMode === scope.mode;
}

/** @aiPurpose Validate untrusted persistence values before the native projection. @aiUsage This internal row shape carries no domain success guarantee. */
interface RecoveryReadRow { readonly [key: string]: unknown }
/** @aiPurpose Reuse each loaded source collection for progress and independent verification. @aiUsage The collector retains its broader financial populations unchanged. */
export interface ReferralRecoveryReadRows {
  users: readonly RecoveryReadRow[]; workspaces: readonly RecoveryReadRow[]; enrollments: readonly RecoveryReadRow[];
  pins: readonly RecoveryReadRow[]; histories: readonly RecoveryReadRow[]; snapshots: readonly RecoveryReadRow[];
  referralPayments: readonly RecoveryReadRow[]; rewards: readonly RecoveryReadRow[]; attempts: readonly RecoveryReadRow[];
  selection: readonly RecoveryReadRow[];
}
