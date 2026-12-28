/** @aiPurpose Decode and validate the native referral evidence identities and financial values shared by collection and proof. */
import { canonical, targetKey } from "@xsaas/saas-server/modules/billing/ledger/values.ts";
import type { ReferralPaymentReceipt } from "@xsaas/saas-server/modules/promotion/referral-payments/contracts.ts";
import type { ReferralSandboxEvidence, ReferralSandboxScope, ReferralSandboxRow } from "./evidence";

/** @aiUsage Reject missing identities, live mode and mismatched original payments before reading or proving rows. */
export function validateScope(scope: ReferralSandboxScope) {
  for (const [key, value] of Object.entries(scope)) {
    check(key === "campaignRevision" ? Number.isSafeInteger(value) && Number(value) > 0 : typeof value === "string" && value.trim().length > 0, `scope:${key}`);
  }
  check(scope.mode === "test" && scope.buyerUserId !== scope.referrerUserId && scope.buyerWorkspaceId !== scope.referrerWorkspaceId, "scope_actors_or_mode");
  const payment = json<unknown[]>(scope.canonicalPaymentId);
  check(Array.isArray(payment) && payment.length === 5 && payment[0] === "stripe" && payment[1] === scope.accountId
    && payment[2] === scope.mode && ["invoice", "payment_intent", "checkout"].includes(text(payment[3])) && text(payment[4]).length > 0, "scope_canonical_payment");
}

/** @aiUsage Require the original provider account and test mode on a native row. */
export function provider({ row, scope }: { row: ReferralSandboxRow; scope: ReferralSandboxScope }) {
  check(row.provider === "stripe" && row.accountId === scope.accountId && row.providerMode === scope.mode, "provider_scope");
}

/** @aiUsage Require the exact personal workspace target without resource scope. */
export function target({ row, workspaceId }: { row: ReferralSandboxRow; workspaceId: string }) {
  check(row.workspaceId === workspaceId && row.scopeKey === targetKey({ workspaceId })
    && row.resourceKind === null && row.resourceId === null, "personal_target");
}

/** @aiUsage Require exactly one native match; absence and ambiguity both fail proof. */
export function one<T>(rows: readonly T[]): T {
  check(rows.length === 1, `missing_or_ambiguous:${rows.length}`);
  return rows[0];
}

/** @aiUsage Reject duplicate values for a named native identity. */
export function unique<T>({ rows, key, label }: { rows: readonly T[]; key: (row: T) => string; label: string }) {
  check(new Set(rows.map(key)).size === rows.length, `duplicate:${label}`);
}

/** @aiUsage Decode a required native JSON field; caller owns its shape proof. */
export function json<T = unknown>(value: unknown): T {
  check(value !== null && value !== undefined, "json_missing");
  return (typeof value === "string" ? JSON.parse(value) : value) as T;
}

/** @aiUsage Require a present native text identity. */
export function text(value: unknown): string {
  check(typeof value === "string" && value.length > 0, "text_missing");
  return value;
}

/** @aiUsage Require an observed safe integer, including signed ledger deltas. */
export function signedInteger(value: unknown): number {
  check(typeof value === "number" && Number.isSafeInteger(value), "invalid_integer");
  return value;
}

/** @aiUsage Require a nonnegative observed safe integer. */
export function integer(value: unknown): number {
  const result = signedInteger(value);
  check(result >= 0, "negative_integer");
  return result;
}

/** @aiUsage Compare canonical native values and report the proof label on mismatch. */
export function equal({ actual, expected, label }: { actual: unknown; expected: unknown; label: string }) {
  check(canonical(actual) === canonical(expected), label);
}

/** @aiUsage Reject unsupported evidence with the stable referral proof error prefix. */
export function check(condition: unknown, code: string): asserts condition {
  if (!condition) {
    throw new Error(`referral_sandbox_evidence:${code}`);
  }
}

/** @aiUsage Select the original payment receipt only after proving every row identity. */
export function selectedReceipt({ scope, records }: ReferralSandboxEvidence) {
  for (const row of records.referralPayments) {
    const receipt = json<ReferralPaymentReceipt>(row.receipt);
    check(row.enrollmentId === scope.enrollmentId && row.buyerUserId === scope.buyerUserId
      && row.identity === receipt.identity && row.canonicalPaymentId === receipt.canonicalPaymentId, "referral_payment_identity");
  }
  const row = one(records.referralPayments.filter((item) => item.canonicalPaymentId === scope.canonicalPaymentId));
  return { row, receipt: json<ReferralPaymentReceipt>(row.receipt) };
}
