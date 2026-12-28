/** @aiPurpose Atomic billing facts, source grants, reservations and scoped history contracts. */
import type { BillingTarget, DefinitionRef } from "@xsaas/saas-server/modules/billing/catalog/contracts.ts";

export const PROMOTION_SOURCE_SCOPE_KEY = "promotion:source";

/** @aiPurpose Name permanent promotion source receipts globally. @aiUsage Fulfillment and ledger share these keys for binding and atomic cancellation guards. */
export function promotionSourceRequestKey({ rewardId, phase }: { rewardId: string; phase: "owner" | "grant" | "revoke" | "hold" }): string {
  return JSON.stringify(["promotion", rewardId, phase]);
}

export interface BillingActor {
  kind: "user" | "system" | "provider";
  id: string;
}

export interface BillingCommand {
  target: BillingTarget;
  requestKey: string;
  actor: BillingActor;
  reason: string;
  correlationId: string;
}

interface QuotaPeriod {
  start: number;
  end: number;
}

export interface BalanceCharge {
  kind: "credit" | "period_quota";
  definition: DefinitionRef;
  unit: string;
  amount: number;
  period?: QuotaPeriod;
}

export interface SourceGrantEffect {
  effectId: string;
  packageRef: DefinitionRef;
  kind: "feature" | "capacity" | "period_quota" | "credit";
  definition: DefinitionRef;
  unit: string;
  amount: number;
  mode: "base" | "add";
  startsAt: number;
  expiresAt: number | null;
  period?: QuotaPeriod;
}

export interface GrantSourceInput extends BillingCommand {
  fulfillmentId?: string;
  sourceKey: string;
  sourceKind: "purchase" | "subscription" | "manual" | "baseline" | "promotion";
  sourceId: string;
  effects: SourceGrantEffect[];
}

export interface ReserveInput extends BillingCommand {
  businessOperation: string;
  meter: DefinitionRef;
  upperBound: number;
  charges: BalanceCharge[];
}

export interface ReservationCommand extends BillingCommand {
  operationId: string;
}

export interface ExtendInput extends ReservationCommand {
  upperBound: number;
  charges: BalanceCharge[];
}

export interface CommitCommand extends ReservationCommand {
  evidence: string;
}

export interface CommitInput extends CommitCommand {
  actualUsage: number;
  charges: BalanceCharge[];
}

export interface ReleaseInput extends ReservationCommand {
  certification: {
    kind: "never_started" | "stopped_without_billable_usage";
    evidence: string;
  };
}

export interface CreditAdjustmentInput extends BillingCommand {
  wallet: DefinitionRef;
  unit: string;
  amount: number;
  expiresAt: number | null;
}

export type UsageCommandLookup =
  | { kind: "reserve" | "consume"; input: ReserveInput }
  | { kind: "extend"; input: ExtendInput }
  // Derived measurements may be omitted for recovery; supplied fields still compare exactly.
  | { kind: "commit"; input: CommitCommand & Partial<Pick<CommitInput, "actualUsage" | "charges">> }
  | { kind: "release"; input: ReleaseInput }
  | { kind: "markStarted" | "markUnknown"; input: ReservationCommand & { evidence: string } };

export interface GrantRecord extends SourceGrantEffect {
  grantId: string;
  target: BillingTarget;
  sourceKey: string;
  sourceKind: GrantSourceInput["sourceKind"];
  sourceId: string;
  revokedAt: number | null;
}

export interface BucketRecord {
  bucketId: string;
  grantId: string;
  kind: BalanceCharge["kind"];
  definition: DefinitionRef;
  unit: string;
  available: number;
  held: number;
  consumed: number;
  expired: number;
  reversed: number;
  startsAt: number;
  expiresAt: number | null;
  period?: QuotaPeriod;
  revoked: boolean;
}

export type OperationState = "reserved" | "started" | "reconciliation_required" | "committed" | "released";

export interface UsageOperation {
  operationId: string;
  target: BillingTarget;
  requestKey: string;
  businessOperation: string;
  initiatingActor: BillingActor;
  correlationId: string;
  meter: DefinitionRef;
  upperBound: number;
  actualUsage: number | null;
  charges: BalanceCharge[];
  settledCharges: BalanceCharge[];
  state: OperationState;
  evidence: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface BillingEvent {
  schemaVersion: 1;
  sequence: number;
  eventId: string;
  target: BillingTarget;
  requestKey: string;
  type: string;
  operationId: string | null;
  grantId: string | null;
  actor: BillingActor;
  reason: string;
  correlationId: string;
  sourceKey: string | null;
  sourceId: string | null;
  packageRef: DefinitionRef | null;
  meter: DefinitionRef | null;
  fulfillmentId: string | null;
  change: BillingEventChange;
  occurredAt: number;
  createdAt: number;
}

export type BillingEventChange =
  | { kind: "checkout"; action: "link_recovered"; purchaseId: string; sessionId: string; admissionId: string | null }
  | { kind: "usage"; state: OperationState; upperBound: number; actualUsage: number | null; charges: BalanceCharge[] }
  | { kind: "grant"; action: "issued" | "revoked"; definition: DefinitionRef; unit: string; amount: number }
  | { kind: "balance"; action: "granted" | "adjusted" | "reversed" | "expired"; definition: DefinitionRef; unit: string; amount: number }
  | { kind: "declined"; code: LedgerFailureCode }
  | { kind: "payment"; action: "pending" | "paid" | "canceled" | "refunded" | "disputed";
      productRef: DefinitionRef; coverageStart: number; coverageEnd: number | null }
  | { kind: "fulfillment"; action: "scheduled" | "pending" | "processing" | "retry_wait" | "blocked" | "succeeded" | "canceled";
      effectId: string; packageRef: DefinitionRef; code: string | null };

export interface BillingEventWrite {
  input: BillingCommand;
  type: string;
  eventId: string;
  now: number;
  occurredAt?: number;
  change: BillingEventChange;
  operationId?: string | null;
  grantId?: string | null;
  sourceKey?: string | null;
  sourceId?: string | null;
  packageRef?: DefinitionRef;
  meter?: DefinitionRef;
  fulfillmentId?: string | null;
  onlyWhenPreviousChanged?: boolean;
}

export interface LedgerEntry {
  entryId: string;
  eventId: string;
  bucketId: string;
  operationId: string | null;
  availableDelta: number;
  heldDelta: number;
  consumedDelta: number;
  expiredDelta: number;
  reversedDelta: number;
  createdAt: number;
}

export interface PageInput {
  target: BillingTarget;
  limit?: number;
  cursor?: string;
  operationId?: string;
  state?: OperationState;
  type?: string;
  from?: number;
  until?: number;
}

export interface BillingPage<T> {
  items: T[];
  nextCursor: string | null;
}

export interface BalanceSummary {
  kind: BalanceCharge["kind"];
  definition: DefinitionRef;
  unit: string;
  period?: QuotaPeriod;
  available: number;
  held: number;
  consumed: number;
  nextExpiry: number | null;
}

export type LedgerFailureCode = "insufficient_balance" | "request_conflict" | "source_conflict" | "not_found" | "terminal_operation" | "invalid_transition" | "upper_bound_exceeded";
export type LedgerResult<T> = { ok: true; value: T } | { ok: false; code: LedgerFailureCode };

/**
 * @aiPurpose Own atomic local billing facts; external execution stays with the business adapter.
 * @aiUsage Construct with createBillingLedger and call only after tenant/resource authorization.
 * @aiBehavior Integer units and UTC millisecond times; receipts are permanent and bind exact parameters.
 */
export interface BillingLedger {
  grantSource(input: GrantSourceInput): Promise<LedgerResult<{ grants: GrantRecord[] }>>;
  revokeGrant(input: BillingCommand & { grantId: string }): Promise<LedgerResult<{ grantId: string; reversed: number; held: number; consumed: number }>>;
  adjustCredits(input: CreditAdjustmentInput): Promise<LedgerResult<{ amount: number }>>;
  reserve(input: ReserveInput): Promise<LedgerResult<UsageOperation>>;
  consume(input: ReserveInput): Promise<LedgerResult<UsageOperation>>;
  extend(input: ExtendInput): Promise<LedgerResult<UsageOperation>>;
  commit(input: CommitInput): Promise<LedgerResult<UsageOperation>>;
  release(input: ReleaseInput): Promise<LedgerResult<UsageOperation>>;
  markStarted(input: ReservationCommand & { evidence: string }): Promise<LedgerResult<UsageOperation>>;
  markUnknown(input: ReservationCommand & { evidence: string }): Promise<LedgerResult<UsageOperation>>;
  getOperation(input: { target: BillingTarget; operationId?: string; requestKey?: string }): Promise<UsageOperation | null>;
  lookupCommandResult(input: UsageCommandLookup): Promise<LedgerResult<UsageOperation> | null>;
  listOperations(input: PageInput): Promise<BillingPage<UsageOperation>>;
  listEvents(input: PageInput): Promise<BillingPage<BillingEvent>>;
  listLedger(input: PageInput): Promise<BillingPage<LedgerEntry>>;
  listGrants(input: PageInput): Promise<BillingPage<GrantRecord>>;
  listBuckets(input: PageInput): Promise<BillingPage<BucketRecord>>;
  getBalanceSummary(input: { target: BillingTarget; now?: number }): Promise<BalanceSummary[]>;
  getBookmark(): string | null;
}

/** Capacity adapters must implement their own atomic admission against their resource store. */
export interface CapacityAdmission {
  admit(input: { target: BillingTarget; entitlement: DefinitionRef; maximum: number; requestKey: string }): Promise<{ admitted: boolean; evidence: string }>;
}
