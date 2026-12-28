/** @aiPurpose Verify scoped collection and fail-closed referral checkpoint proofs with synthetic native rows. */
import { describe, expect, it } from "vitest";
import { assertReferralSandboxCheckpoint, collectReferralSandboxEvidence } from "./evidence";
import { SCOPE, pendingEvidence, creditedEvidence, refundedEvidence, clone } from "./evidence.fixture.ts";
import type { ReferralSandboxRecords } from "./evidence";

describe("referral Sandbox evidence", () => {
  it("shares native observation sources with recovery progress without duplicate table listings", async () => {
    const statements: string[] = [];
    const evidence = await collectReferralSandboxEvidence({ scope: SCOPE, recovery: { now: 1793606346102 }, query: async ({ sql }) => {
      statements.push(sql);
      return [];
    } });
    const tables = statements.flatMap((sql) => /^SELECT \* FROM ([a-z_]+) WHERE /.exec(sql)?.[1] ?? []);
    expect(new Set(tables).size).toBe(tables.length);
    expect(statements.filter((sql) => sql.startsWith("WITH work AS ("))).toHaveLength(1);
    expect(evidence.recoveryProgress).toMatchObject({ action: "unavailable", lastOutcome: "unknown" });
    expect(() => assertReferralSandboxCheckpoint({ evidence, stage: "waiting" })).toThrow("missing_or_ambiguous");
  });

  it("loads each collection with bounded identities and no truncating query", async () => {
    const calls: { sql: string; params: readonly (string | number | null)[] }[] = [];
    const evidence = await collectReferralSandboxEvidence({ scope: SCOPE, query: async (input) => {
      calls.push(input);
      return [];
    } });

    expect(calls.length).toBeGreaterThan(15);
    expect(calls.every((call) => /^SELECT \* FROM /.test(call.sql) && !/\bLIMIT\b/i.test(call.sql))).toBe(true);
    expect(calls.every((call) => call.params.length > 0)).toBe(true);
    expect(evidence.scope).toEqual(SCOPE);
    expect(Object.keys(evidence.records)).toContain("referralPayments");
    expect(() => assertReferralSandboxCheckpoint({ evidence, stage: "waiting" })).toThrow("referral_sandbox_evidence:missing_or_ambiguous:0");
  });

  it("accepts a pending referral reward with no promotion grant and reconciles every purchased-credit bucket component", () => {
    const evidence = pendingEvidence();
    const records: ReferralSandboxRecords = evidence.records;
    expect(records.grants).toHaveLength(1);
    expect(() => assertReferralSandboxCheckpoint({ evidence, stage: "waiting" })).not.toThrow();
    expect(() => assertReferralSandboxCheckpoint({ evidence, stage: "waiting", prior: evidence })).not.toThrow();
  });

  it("rejects live mode and canonical-payment account drift", () => {
    const live = pendingEvidence();
    Object.assign(live.scope, { mode: "live" });
    expect(() => assertReferralSandboxCheckpoint({ evidence: live, stage: "waiting" })).toThrow("scope_actors_or_mode");

    const mismatched = pendingEvidence();
    mismatched.scope.canonicalPaymentId = JSON.stringify(["stripe", "acct_other", "test", "payment_intent", "pi_test_1"]);
    expect(() => assertReferralSandboxCheckpoint({ evidence: mismatched, stage: "waiting" })).toThrow("scope_canonical_payment");
  });

  it("rejects missing history completion, a non-pending reward, and a changed ledger component", () => {
    const evidence = pendingEvidence();
    const incomplete = clone(evidence);
    incomplete.records.histories = incomplete.records.histories.map((row) => ({ ...row, stage: "sessions" }));
    expect(() => assertReferralSandboxCheckpoint({ evidence: incomplete, stage: "waiting" })).toThrow("history_incomplete");

    const prematurelyCredited = clone(evidence);
    prematurelyCredited.records.rewards = prematurelyCredited.records.rewards.map((row) => ({ ...row, status: "succeeded" }));
    expect(() => assertReferralSandboxCheckpoint({ evidence: prematurelyCredited, stage: "waiting" })).toThrow("waiting_state");

    const unbalanced = clone(evidence);
    unbalanced.records.ledger = unbalanced.records.ledger.map((row) => row.bucketId === "bucket_purchase"
      ? { ...row, availableDelta: 19 } : row);
    expect(() => assertReferralSandboxCheckpoint({ evidence: unbalanced, stage: "waiting" })).toThrow("ledger_component:available");
  });

  it("requires an earlier checkpoint before a credited or refunded claim can prove idempotency", () => {
    const evidence = pendingEvidence();
    expect(() => assertReferralSandboxCheckpoint({ evidence, stage: "credited" })).toThrow("prior_checkpoint_required");
    expect(() => assertReferralSandboxCheckpoint({ evidence, stage: "partial_refund" })).toThrow("prior_checkpoint_required");
  });

  it("proves issued credit, partial reversal and full native cancellation without rewriting partial reversal history", () => {
    const waiting = pendingEvidence();
    const credited = creditedEvidence();
    assertReferralSandboxCheckpoint({ evidence: credited, stage: "credited", prior: waiting });
    const partial = refundedEvidence({ prior: credited, full: false });
    assertReferralSandboxCheckpoint({ evidence: partial, stage: "partial_refund", prior: credited });
    assertReferralSandboxCheckpoint({ evidence: partial, stage: "partial_refund", prior: partial });
    const full = refundedEvidence({ prior: partial, full: true });
    assertReferralSandboxCheckpoint({ evidence: full, stage: "full_refund", prior: partial });
    assertReferralSandboxCheckpoint({ evidence: full, stage: "full_refund", prior: full });
    expect(full.records.requests.find((row) => row.requestKey === JSON.stringify(["promotion", "reward_rebate", "reversal-state"]))?.parameters)
      .toEqual(partial.records.requests.find((row) => row.requestKey === JSON.stringify(["promotion", "reward_rebate", "reversal-state"]))?.parameters);
  });

  it("rejects the obsolete complete-history cursor", () => {
    const evidence = pendingEvidence();
    Object.assign(evidence.records.histories[0], { customerIndex: 0 });
    expect(() => assertReferralSandboxCheckpoint({ evidence, stage: "waiting" })).toThrow("history_customers_incomplete");
  });

  it("keeps native Catalog identity separate from remote Product and Price facts", () => {
    const evidence = pendingEvidence();
    expect(evidence.records.purchases[0]).not.toHaveProperty("priceId");
    assertReferralSandboxCheckpoint({ evidence, stage: "waiting" });
    const wrong = clone(evidence);
    const fact = wrong.records.paymentFacts[0].fact as Record<string, unknown>;
    fact.productId = "product";
    expect(() => assertReferralSandboxCheckpoint({ evidence: wrong, stage: "waiting" })).toThrow("payment_fact_identity");
  });

  it.each(["reward", "fulfillment", "receipt", "historical_receipt", "grant", "bucket", "history"] as const)("rejects inconsistent full cancellation %s", (kind) => {
    const partial = refundedEvidence({ prior: creditedEvidence(), full: false });
    const full = refundedEvidence({ prior: partial, full: true });
    if (kind === "reward") {
      Object.assign(full.records.rewards[0], { status: "succeeded" });
    }
    if (kind === "fulfillment") {
      Object.assign(full.records.fulfillments[0], { status: "succeeded" });
    }
    if (kind === "receipt") {
      full.records.receipts = full.records.receipts.filter((row) => row.requestKey !== "promotion:revoke:grant_rebate");
    }
    if (kind === "historical_receipt") {
      full.records.receipts = full.records.receipts.filter((row) => row.requestKey !== "partial-reversal");
    }
    if (kind === "grant") {
      Object.assign(full.records.grants.find((row) => row.grantId === "grant_rebate")!, { revokedAt: null });
    }
    if (kind === "bucket") {
      Object.assign(full.records.buckets.find((row) => row.grantId === "grant_rebate")!, { reversed: 9 });
    }
    if (kind === "history") {
      const state = full.records.requests.find((row) => row.requestKey === JSON.stringify(["promotion", "reward_rebate", "reversal-state"]))!;
      Object.assign(state, { parameters: { ...(state.parameters as object), cumulativeQuantity: 10 } });
    }
    expect(() => assertReferralSandboxCheckpoint({ evidence: full, stage: "full_refund", prior: partial })).toThrow("referral_sandbox_evidence:");
  });
});
