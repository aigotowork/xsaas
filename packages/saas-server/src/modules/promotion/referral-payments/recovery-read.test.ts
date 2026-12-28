/** @aiPurpose Exercise the native SQL window, stored due and fail-closed progress across bounded recovery observations. */
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it, vi } from "vitest";
import { projectReferralRecoveryProgress, shouldDispatchReferralRecovery, decodeReferralRecoveryReadRows } from "./recovery-read";
import { createReferralRecoveryCandidateQuery, createReferralRecoveryReadPlan } from "@xsaas/saas-server/modules/promotion/repository/index.ts";
import type { ReferralPaymentAward, ReferralPaymentReceipt, ReferralPaymentRecoveryScope } from "./contracts";

vi.mock("server-only", () => ({}));

const UPDATED_AT = 1793606286102;
const RECOVER_AT = 1793606346102;
const SCOPE: ReferralPaymentRecoveryScope = { provider: "stripe", accountId: "account", mode: "test", buyerUserId: "buyer",
  buyerWorkspaceId: "buyer-space", enrollmentId: "enrollment", campaignId: "campaign", campaignRevision: 1, ruleKey: "rule",
  canonicalPaymentId: JSON.stringify(["stripe", "account", "test", "payment_intent", "payment"]),
  referrerUserId: "referrer", referrerWorkspaceId: "referrer-space" };

describe("native scoped referral recovery progress", () => {
  it.each([RECOVER_AT - 1, RECOVER_AT, RECOVER_AT + 1])("recovers a native initial review without pin at stored due %i", (now) => {
    const db = database();
    try {
      const projected = project({ db, now });
      expect(db.prepare("SELECT count(*) AS count FROM promotion_referral_payment_scope").get()?.count).toBe(0);
      expect(projected.action).toBe(now < RECOVER_AT ? "not_due" : "ready");
      expect(projected.selected).toBe(now >= RECOVER_AT);
      expect(projected.recoverAt).toBe(RECOVER_AT);
      expect(projected.lastOutcome).toBe("unknown");
      expect(projected.history).toMatchObject({ phase: "sessions", progress: { status: "scanning", completeThrough: null } });
      expect(projected.receipt).toMatchObject({ decision: "review", reviewCode: "incomplete_history" });
    } finally {
      db.close();
    }
  });

  it.each([RECOVER_AT - 1, RECOVER_AT])("requires an exact pin after an original award exists at %i", (now) => {
    const db = database();
    try {
      const row = db.prepare("SELECT receipt FROM promotion_referral_payment").get()!;
      const receipt: ReferralPaymentReceipt = JSON.parse(String(row.receipt));
      const review = project({ db, now });
      expect(review.action).toBe(now < RECOVER_AT ? "not_due" : "ready");
      const award: ReferralPaymentAward = { identity: receipt.identity, canonicalPaymentId: receipt.canonicalPaymentId,
        ordinal: 1, evidenceId: "original", originalEligibleMinor: 1000, refundedEligibleMinor: 0, originalQuantity: 10,
        retainedQuantity: 10, revokeQuantity: 0, availableAt: RECOVER_AT,
        terms: { packageRef: { id: "package", revision: 1 }, quantity: 10, delaySeconds: 120, budgetUnits: 10 } };
      const awarded: ReferralPaymentReceipt = { ...receipt, version: 2, originalAward: award, decision: { status: "waiting", award } };
      db.prepare("UPDATE promotion_referral_payment SET receipt = ?, version = ?").run(JSON.stringify(awarded), awarded.version);
      expect(project({ db, now })).toMatchObject({ action: "unavailable", selected: false });
      db.prepare("INSERT INTO promotion_referral_payment_scope VALUES (?, ?)").run("enrollment", JSON.stringify(receipt.enrollment.providerScope));
      expect(project({ db, now })).toMatchObject({ action: now < RECOVER_AT ? "not_due" : "ready", recoverAt: RECOVER_AT,
        receipt: { version: 2, decision: "waiting" } });
      db.prepare("UPDATE promotion_referral_payment_scope SET providerScope = ?").run(JSON.stringify({ ...receipt.enrollment.providerScope, accountId: "foreign" }));
      expect(project({ db, now })).toMatchObject({ action: "unavailable", selected: false });
    } finally {
      db.close();
    }
  });

  it("accepts an exact existing pin for a review without an original award", () => {
    const db = database();
    try {
      db.prepare("INSERT INTO promotion_referral_payment_scope VALUES (?, ?)").run("enrollment", JSON.stringify({ provider: "stripe", accountId: "account", mode: "test" }));
      expect(project({ db, now: RECOVER_AT })).toMatchObject({ action: "ready", selected: true, receipt: { decision: "review" } });
    } finally {
      db.close();
    }
  });

  it("preserves global five-buyer fairness before projecting scope and never returns their identities", () => {
    const db = database();
    try {
      for (let index = 0; index < 5; index += 1) {
        db.prepare("INSERT INTO promotion_enrollment VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)").run("other-enrollment-" + index,
          "aaa-" + index, "campaign", 1, "rule", "payment", "referrer", "referrer-space", null);
        db.prepare("INSERT INTO commerce_payment_snapshot VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)").run("stripe", "account", "test",
          "other-" + index, "other-event-" + index, "aaa-" + index, "other-space", UPDATED_AT - 1, JSON.stringify({ state: "paid" }));
      }
      const progress = project({ db, now: RECOVER_AT });
      expect(progress).toMatchObject({ action: "ready", selected: false });
      expect(JSON.stringify(progress)).not.toContain("aaa-");
      const statement = createReferralRecoveryCandidateQuery({ now: RECOVER_AT });
      expect(db.prepare(statement.sql).all(...statement.params)).toHaveLength(5);
      expect(shouldDispatchReferralRecovery({ progress })).toBe(false);
    } finally {
      db.close();
    }
  });

  it("allows one bootstrap only with the scoped paid/enrollment ownership facts", () => {
    const db = database();
    try {
      db.exec("DELETE FROM promotion_referral_payment");
      const progress = project({ db, now: UPDATED_AT });
      expect(progress).toMatchObject({ action: "ready", receipt: null, lastOutcome: "unknown" });
      expect(shouldDispatchReferralRecovery({ progress })).toBe(true);
      expect(shouldDispatchReferralRecovery({ progress, previous: progress })).toBe(false);
      db.exec("DELETE FROM commerce_payment_snapshot");
      expect(project({ db, now: UPDATED_AT }).action).toBe("unavailable");
    } finally {
      db.close();
    }
  });

  it("observes postpone without a business version change and new immutable money without a new identity", () => {
    const db = database();
    try {
      const original = project({ db, now: RECOVER_AT });
      db.prepare("UPDATE promotion_referral_payment SET recoverAt = ?").run(RECOVER_AT + 12345);
      const postponed = project({ db, now: RECOVER_AT });
      expect(postponed.receipt?.version).toBe(original.receipt?.version);
      expect(postponed.action).toBe("not_due");
      expect(shouldDispatchReferralRecovery({ progress: postponed, previous: original })).toBe(false);
      const prior = db.prepare("SELECT * FROM commerce_payment_snapshot").get()!;
      const snapshot = JSON.parse(String(prior.snapshot));
      snapshot.eventId = "new-original-observation";
      snapshot.observedAt = RECOVER_AT + 1;
      db.prepare("INSERT INTO commerce_payment_snapshot VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)").run("stripe", "account", "test",
        SCOPE.canonicalPaymentId, snapshot.eventId, "buyer", "buyer-space", snapshot.observedAt, JSON.stringify(snapshot));
      const newer = project({ db, now: RECOVER_AT + 1 });
      expect(newer).toMatchObject({ action: "ready", scope: { canonicalPaymentId: SCOPE.canonicalPaymentId } });
      expect(newer.observations).toHaveLength(2);
      expect(shouldDispatchReferralRecovery({ progress: newer, previous: original })).toBe(true);
    } finally {
      db.close();
    }
  });

  it("does not treat null due, an attempt timestamp or HTTP-like outcome as demonstrated advancement", () => {
    const db = database();
    try {
      const original = project({ db, now: RECOVER_AT });
      db.prepare("INSERT INTO promotion_referral_payment_recovery VALUES (?, ?)").run("buyer", RECOVER_AT);
      const attempted = project({ db, now: RECOVER_AT + 1 });
      expect(attempted.lastAttemptAt).toBe(RECOVER_AT);
      expect(attempted.lastOutcome).toBe("unknown");
      expect(shouldDispatchReferralRecovery({ progress: attempted, previous: original })).toBe(false);
      db.exec("UPDATE promotion_referral_payment SET recoverAt = NULL");
      expect(project({ db, now: RECOVER_AT }).action).toBe("none");
    } finally {
      db.close();
    }
  });

  it.each(["duplicate", "foreign-buyer", "foreign-target", "foreign-pin", "missing-owner", "missing-award", "missing-identity"])("fails closed for %s", (failure) => {
    const db = database();
    try {
      if (failure === "duplicate") {
        db.exec("INSERT INTO promotion_referral_payment SELECT * FROM promotion_referral_payment");
      } else if (failure === "foreign-buyer") {
        db.exec("UPDATE commerce_payment_snapshot SET buyerId = 'other'");
      } else if (failure === "foreign-target") {
        db.exec("UPDATE promotion_enrollment SET workspaceId = 'other'");
      } else if (failure === "foreign-pin") {
        db.prepare("INSERT INTO promotion_referral_payment_scope VALUES (?, ?)").run("enrollment", JSON.stringify({ provider: "stripe", accountId: "other", mode: "test" }));
      } else if (failure === "missing-award") {
        db.exec("UPDATE promotion_referral_payment SET receipt = json_remove(receipt, '$.originalAward')");
      } else if (failure === "missing-identity") {
        db.exec("UPDATE promotion_referral_payment SET identity = NULL");
      } else {
        db.exec("DELETE FROM team WHERE id = 'buyer-space'");
      }
      const progress = project({ db, now: RECOVER_AT });
      expect(progress).toMatchObject({ action: "unavailable", selected: false, receipt: null, observations: [], reward: null });
      expect(shouldDispatchReferralRecovery({ progress })).toBe(false);
    } finally {
      db.close();
    }
  });
});

function project({ db, now }: { db: DatabaseSync; now: number }) {
  const plan = createReferralRecoveryReadPlan({ scope: SCOPE, now });
  const rows = decodeReferralRecoveryReadRows(Object.fromEntries(Object.entries(plan).map(([key, statement]) => [key, db.prepare(statement.sql).all(...statement.params)])));
  return projectReferralRecoveryProgress({ scope: SCOPE, now, rows });
}

function database() {
  const db = new DatabaseSync(":memory:");
  db.exec(`CREATE TABLE user(id TEXT); CREATE TABLE team(id TEXT, personalOwnerId TEXT);
    CREATE TABLE promotion_enrollment(enrollmentId TEXT, userId TEXT, campaignId TEXT, campaignRevision INTEGER, ruleKey TEXT,
      sourceKind TEXT, targetUserId TEXT, workspaceId TEXT, rejectionCode TEXT);
    CREATE TABLE promotion_referral_payment_scope(enrollmentId TEXT, providerScope TEXT);
    CREATE TABLE commerce_payment_history(provider TEXT, accountId TEXT, providerMode TEXT, buyerId TEXT, customerIds TEXT,
      customerIndex INTEGER, scanId TEXT, stage TEXT, cursor TEXT, startedAt INTEGER, completeThrough INTEGER, reviewReason TEXT, updatedAt INTEGER);
    CREATE TABLE commerce_payment_snapshot(provider TEXT, accountId TEXT, providerMode TEXT, paymentId TEXT, eventId TEXT,
      buyerId TEXT, workspaceId TEXT, observedAt INTEGER, snapshot TEXT);
    CREATE TABLE promotion_referral_payment(id TEXT, identity TEXT, enrollmentId TEXT, buyerUserId TEXT, canonicalPaymentId TEXT,
      receipt TEXT, version INTEGER, updatedAt INTEGER, recoverAt INTEGER);
    CREATE TABLE promotion_referral_payment_recovery(buyerUserId TEXT, lastAttemptAt INTEGER);
    CREATE TABLE promotion_reward(rewardId TEXT, campaignId TEXT, campaignRevision INTEGER, ruleKey TEXT, targetUserId TEXT,
      sourceId TEXT, sourceKind TEXT, workspaceId TEXT, startsAt INTEGER, nextAttemptAt INTEGER, status TEXT);
    INSERT INTO user VALUES ('buyer'), ('referrer');
    INSERT INTO team VALUES ('buyer-space','buyer'), ('referrer-space','referrer');
    INSERT INTO promotion_enrollment VALUES ('enrollment','buyer','campaign',1,'rule','payment','referrer','referrer-space',NULL);`);
  const snapshot = { provider: "stripe", accountId: "account", mode: "test", buyerId: "buyer", target: { workspaceId: "buyer-space" },
    paymentId: SCOPE.canonicalPaymentId, eventId: "original", observedAt: UPDATED_AT - 1, state: "paid" };
  db.prepare("INSERT INTO commerce_payment_snapshot VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)").run("stripe", "account", "test",
    SCOPE.canonicalPaymentId, "original", "buyer", "buyer-space", snapshot.observedAt, JSON.stringify(snapshot));
  const receipt: ReferralPaymentReceipt = { identity: "original-receipt", enrollment: { enrollmentId: "enrollment", buyerUserId: "buyer", buyerWorkspaceId: "buyer-space",
    campaignId: "campaign", campaignRevision: 1, ruleKey: "rule", target: { userId: "referrer", workspaceId: "referrer-space" },
    providerScope: { provider: "stripe", accountId: "account", mode: "test" }, registeredAt: UPDATED_AT - 20000,
    startsAt: UPDATED_AT - 10000, paymentsUntil: UPDATED_AT + 1000000,
    rule: { firstPayments: 2, paymentWindowSeconds: 1000, waitingSeconds: 120, combinesWithDiscount: true,
      productRefs: [{ id: "product", revision: 1 }], reward: { kind: "fixed_package",
        terms: { packageRef: { id: "package", revision: 1 }, quantity: 10, delaySeconds: 120, budgetUnits: 10 } } } },
  canonicalPaymentId: SCOPE.canonicalPaymentId, decision: { status: "review", code: "incomplete_history" },
  originalAward: null, cumulativeRevokeQuantity: 0, admissionFailure: null, admissionAttempted: false,
  reversalStatus: "none", version: 1, createdAt: UPDATED_AT, updatedAt: UPDATED_AT, rewardId: null };
  db.prepare("INSERT INTO promotion_referral_payment VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)").run("receipt", receipt.identity,
    "enrollment", "buyer", SCOPE.canonicalPaymentId, JSON.stringify(receipt), 1, UPDATED_AT, RECOVER_AT);
  db.prepare("INSERT INTO commerce_payment_history VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)").run("stripe", "account", "test",
    "buyer", JSON.stringify(["customer"]), 0, "original-scan", "sessions", null, 1793606285000, null, null, UPDATED_AT);
  return db;
}
