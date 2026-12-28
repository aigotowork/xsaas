/** @aiPurpose Collect scoped native financial records and expose referral checkpoint proof contracts. */
import { projectReferralRecoveryProgress } from "@xsaas/saas-server/modules/promotion/referral-payments/recovery-read.ts";
import { createReferralRecoveryReadPlan } from "@xsaas/saas-server/modules/promotion/repository/observation/index.ts";
import type { ReferralPaymentRecoveryProgress, ReferralPaymentRecoveryScope } from "@xsaas/saas-server/modules/promotion/referral-payments/contracts.ts";
import { validateScope, text, check } from "./evidence-values";
export { assertReferralSandboxCheckpoint } from "./evidence-checkpoint";

/** @aiPurpose Pin both actors and the original native payment. @aiUsage Supply identities retained by the parent browser/SDK journey; mode must be test. */
export interface ReferralSandboxScope {
  runId: string;
  accountId: string;
  mode: "test";
  purchaseId: string;
  canonicalPaymentId: string;
  originalEventId: string;
  buyerUserId: string;
  buyerWorkspaceId: string;
  referrerUserId: string;
  referrerWorkspaceId: string;
  enrollmentId: string;
  campaignId: string;
  campaignRevision: number;
  ruleKey: string;
}

/** @aiPurpose Preserve native SELECT rows, including serialized D1 JSON columns. @aiUsage JSON columns may also be decoded by an existing transport. */
export interface ReferralSandboxRow { readonly [column: string]: unknown }

/** @aiPurpose Read complete results through the parent's authorized D1 transport. @aiUsage Execute the supplied parameterized SELECT without truncation; reject transport errors. */
export interface ReferralSandboxQuery {
  (input: { sql: string; params: readonly (string | number | null)[] }): Promise<readonly ReferralSandboxRow[]>;
}

/** @aiPurpose Retain all matched native rows rather than caller-authored normalized facts. @aiUsage Billing collections include both actor workspaces to retain unrelated control balances. */
export interface ReferralSandboxRecords {
  users: readonly ReferralSandboxRow[];
  workspaces: readonly ReferralSandboxRow[];
  referralCodes: readonly ReferralSandboxRow[];
  registrations: readonly ReferralSandboxRow[];
  enrollments: readonly ReferralSandboxRow[];
  revisions: readonly ReferralSandboxRow[];
  pins: readonly ReferralSandboxRow[];
  histories: readonly ReferralSandboxRow[];
  snapshots: readonly ReferralSandboxRow[];
  referralPayments: readonly ReferralSandboxRow[];
  purchases: readonly ReferralSandboxRow[];
  paymentFacts: readonly ReferralSandboxRow[];
  claims: readonly ReferralSandboxRow[];
  rewards: readonly ReferralSandboxRow[];
  sources: readonly ReferralSandboxRow[];
  fulfillments: readonly ReferralSandboxRow[];
  grants: readonly ReferralSandboxRow[];
  buckets: readonly ReferralSandboxRow[];
  ledger: readonly ReferralSandboxRow[];
  events: readonly ReferralSandboxRow[];
  requests: readonly ReferralSandboxRow[];
  receipts: readonly ReferralSandboxRow[];
}

/** @aiPurpose Archive a detached checkpoint with its exact scope. @aiUsage Collection is read-only; only parent execution can establish live provenance. */
export interface ReferralSandboxEvidence { scope: ReferralSandboxScope; records: ReferralSandboxRecords; recoveryProgress?: ReferralPaymentRecoveryProgress }

/** @aiPurpose Name the four supported real journey checkpoints. @aiUsage Waiting requires a pending reward with zero Billing grants; refund stages require successful original-source reversal. */
export type ReferralSandboxStage = "waiting" | "credited" | "partial_refund" | "full_refund";

/** @aiPurpose Load every scoped record without LIMIT or inferred financial facts. @aiUsage The parent supplies an authorized read transport; missing joins fail during assertion. */
export async function collectReferralSandboxEvidence({ scope, query, recovery }: {
  scope: ReferralSandboxScope; query: ReferralSandboxQuery; recovery?: { now: number };
}): Promise<ReferralSandboxEvidence> {
  validateScope(scope);
  const pinned = structuredClone(scope);
  const recoveryScope: ReferralPaymentRecoveryScope = { provider: "stripe", accountId: pinned.accountId, mode: pinned.mode,
    buyerUserId: pinned.buyerUserId, buyerWorkspaceId: pinned.buyerWorkspaceId, enrollmentId: pinned.enrollmentId,
    campaignId: pinned.campaignId, campaignRevision: pinned.campaignRevision, ruleKey: pinned.ruleKey,
    canonicalPaymentId: pinned.canonicalPaymentId, referrerUserId: pinned.referrerUserId, referrerWorkspaceId: pinned.referrerWorkspaceId };
  const plan = createReferralRecoveryReadPlan({ scope: recoveryScope, now: recovery?.now ?? 0 });
  async function read({ table, where, params }: { table: string; where: string; params: readonly (string | number | null)[] }) {
    return readPlan({ sql: `SELECT * FROM ${table} WHERE ${where}`, params });
  }
  async function readPlan(statement: { sql: string; params: readonly (string | number | null)[] }) {
    const rows = await query(statement);
    check(Array.isArray(rows), "query_results_missing");
    return structuredClone(rows);
  }
  const [users, workspaces, registrations, enrollments, revisions, pins, histories, snapshots, referralPayments,
    purchases, paymentFacts, claims, rewards, attempts, selection] = await Promise.all([
    readPlan(plan.users),
    readPlan(plan.workspaces),
    read({ table: "promotion_registration", where: '"userId" = ?', params: [pinned.buyerUserId] }),
    readPlan(plan.enrollments),
    read({ table: "promotion_campaign_revision", where: '"campaignId" = ? AND revision = ?', params: [pinned.campaignId, pinned.campaignRevision] }),
    readPlan(plan.pins),
    readPlan(plan.histories),
    readPlan(plan.snapshots),
    readPlan(plan.referralPayments),
    read({ table: "billing_purchase", where: "id = ?", params: [pinned.purchaseId] }),
    read({ table: "billing_payment_fact", where: '"purchaseId" = ?', params: [pinned.purchaseId] }),
    read({ table: "promotion_claim", where: '("actorUserId" = ? AND "campaignId" = ? AND "ruleKey" = ?) OR ("sourceKind" = ? AND "sourceId" = ? AND "workspaceId" = ?)',
      params: [pinned.buyerUserId, pinned.campaignId, pinned.ruleKey, "payment", pinned.canonicalPaymentId, pinned.referrerWorkspaceId] }),
    readPlan(plan.rewards),
    recovery ? readPlan(plan.attempts) : Promise.resolve([]),
    recovery ? readPlan(plan.selection) : Promise.resolve([]),
  ]);
  const registration = registrations.find((row) => row.userId === pinned.buyerUserId);
  const referralCodes = registration?.referralCode
    ? await read({ table: "promotion_referral_code", where: 'code = ? AND "userId" = ? AND "workspaceId" = ?',
      params: [text(registration.referralCode), pinned.referrerUserId, pinned.referrerWorkspaceId] }) : [];
  const sourceIds = [pinned.purchaseId, ...rewards.map((row) => text(row.rewardId))];
  const financialParams = [pinned.buyerWorkspaceId, pinned.referrerWorkspaceId, ...sourceIds];
  const financialWhere = `"workspaceId" IN (?, ?) OR "sourceId" IN (${placeholders(sourceIds)})`;
  const sourceKeys = rewards.flatMap((row) => ["owner", "grant", "hold", "revoke", "reversal-state"].map((phase) => JSON.stringify(["promotion", row.rewardId, phase])));
  const [sources, fulfillments, grants, requests, receipts] = await Promise.all([
    read({ table: "billing_source", where: financialWhere, params: financialParams }),
    read({ table: "billing_fulfillment", where: financialWhere, params: financialParams }),
    read({ table: "billing_grant", where: financialWhere, params: financialParams }),
    read({ table: "billing_commerce_request", where: `"workspaceId" IN (?, ?)${sourceKeys.length ? ` OR "requestKey" IN (${placeholders(sourceKeys)})` : ""}`,
      params: [pinned.buyerWorkspaceId, pinned.referrerWorkspaceId, ...sourceKeys] }),
    read({ table: "billing_receipt", where: `"workspaceId" IN (?, ?) OR (json_valid(command) AND json_extract(command, '$.input.source.rewardId') IN (${placeholders(sourceIds)}))`, params: financialParams }),
  ]);
  const grantIds = grants.map((row) => text(row.grantId));
  const buckets = await read({ table: "billing_bucket", where: `"workspaceId" IN (?, ?)${grantIds.length ? ` OR "grantId" IN (${placeholders(grantIds)})` : ""}`,
    params: [pinned.buyerWorkspaceId, pinned.referrerWorkspaceId, ...grantIds] });
  const bucketIds = buckets.map((row) => text(row.bucketId));
  const ledger = await read({ table: "billing_ledger", where: `"workspaceId" IN (?, ?)${bucketIds.length ? ` OR "bucketId" IN (${placeholders(bucketIds)})` : ""}`,
    params: [pinned.buyerWorkspaceId, pinned.referrerWorkspaceId, ...bucketIds] });
  const eventIds = [...new Set(ledger.map((row) => text(row.eventId)))];
  const events = await read({ table: "billing_event", where: `(${financialWhere})${eventIds.length ? ` OR "eventId" IN (${placeholders(eventIds)})` : ""}`,
    params: [...financialParams, ...eventIds] });
  const evidence = { scope: pinned, records: { users, workspaces, referralCodes, registrations, enrollments, revisions, pins, histories, snapshots,
    referralPayments, purchases, paymentFacts, claims, rewards, sources, fulfillments, grants, buckets, ledger, events, requests, receipts } };
  if (recovery) {
    Object.assign(evidence, { recoveryProgress: projectReferralRecoveryProgress({ scope: recoveryScope, now: recovery.now,
      rows: { users, workspaces, enrollments, pins, histories, snapshots, referralPayments, rewards, attempts, selection } }) });
  }
  freeze(evidence);
  return evidence;
}

function placeholders(values: readonly unknown[]): string {
  check(values.length > 0, "empty_query_scope");
  return values.map(() => "?").join(", ");
}

function freeze(value: unknown): void {
  if (value !== null && typeof value === "object") {
    for (const child of Object.values(value)) {
      freeze(child);
    }
    Object.freeze(value);
  }
}
