/** @aiPurpose Persist rebate decisions before original-source reward and cumulative reversal effects. */
import "server-only";
import { canonical } from "@xsaas/saas-server/modules/billing/ledger/index.ts";
import { referralPaymentIdentity, selectReferralPayment } from "./policy";
import type { ReferralPaymentDecision, ReferralPaymentEnrollment, ReferralPaymentPorts, ReferralPaymentReceipt, ReferralPaymentsService, ReferralPaymentSelection } from "./contracts";

/** @aiPurpose Compose trusted fact, enrollment, D1 and Billing boundaries. @aiUsage Ports must enforce source idempotency and cumulative reversal on the original reward. */
export function createReferralPaymentsService(ports: ReferralPaymentPorts): ReferralPaymentsService {
  return {
    async preview({ enrollmentId, canonicalPaymentId }) {
      const enrollment = await ports.getEnrollment({ enrollmentId });
      if (!enrollment) {
        return { status: "review", code: "payment_missing" };
      }
      return (await evaluate({ enrollment, canonicalPaymentId, ports })).selection;
    },
    async reconcile({ enrollmentId, canonicalPaymentId }) {
      const enrollment = await ports.getEnrollment({ enrollmentId });
      if (!enrollment) {
        return null;
      }
      const identity = referralPaymentIdentity({ enrollment, canonicalPaymentId });
      const evaluated = await evaluate({ enrollment, canonicalPaymentId, ports });
      if (evaluated.selection.status === "coverage_pending") {
        return ports.getReceipt({ identity });
      }
      const existing = evaluated.previous.find((receipt) => receipt.identity === identity);
      const receipt = createReceipt({ identity, enrollment, canonicalPaymentId, existing, decision: evaluated.selection, now: ports.now() });
      if (!await ports.saveReceipt({ receipt, expectedVersion: existing?.version ?? null })) {
        return ports.getReceipt({ identity });
      }
      if (!hasAward(receipt.decision)) {
        return reviewReceipt({ receipt, decision: receipt.decision, ports });
      }
      return applyAward({ receipt, decision: receipt.decision, ports });
    },
  };
}

function createReceipt({ identity, enrollment, canonicalPaymentId, existing, decision: initialDecision, now }: {
  identity: string; enrollment: ReferralPaymentEnrollment; canonicalPaymentId: string;
  existing: ReferralPaymentReceipt | undefined; decision: ReferralPaymentDecision; now: number;
}): ReferralPaymentReceipt {
  assertReceiptEnrollment({ existing, enrollment });
  const decision = receiptDecision({ existing, proposed: initialDecision });
  const receipt: ReferralPaymentReceipt = {
    identity, enrollment, canonicalPaymentId, decision, rewardId: existing?.rewardId ?? null,
    ...receiptAwardProgress({ existing, decision }),
    createdAt: existing?.createdAt ?? now,
    updatedAt: now, version: (existing?.version ?? 0) + 1,
  };
  return receipt;
}

function assertReceiptEnrollment({ existing, enrollment }: {
  existing: ReferralPaymentReceipt | undefined; enrollment: ReferralPaymentEnrollment;
}): void {
  if (existing && canonical(existing.enrollment) !== canonical(enrollment)
    && (existing.originalAward !== null || canonical({ ...existing.enrollment, providerScope: enrollment.providerScope }) !== canonical(enrollment))) {
    throw new Error("promotion_rebate_enrollment_conflict");
  }
}

function receiptAwardProgress({ existing, decision }: {
  existing: ReferralPaymentReceipt | undefined; decision: ReferralPaymentDecision;
}): Pick<ReferralPaymentReceipt, "originalAward" | "cumulativeRevokeQuantity" | "admissionFailure" | "admissionAttempted" | "reversalStatus"> {
  const award = hasAward(decision) ? decision.award : null;
  return {
    originalAward: existing?.originalAward ?? award,
    cumulativeRevokeQuantity: award ? award.revokeQuantity : existing?.cumulativeRevokeQuantity ?? 0,
    admissionFailure: null,
    admissionAttempted: (existing?.admissionAttempted ?? false) || (award !== null && award.retainedQuantity > 0),
    reversalStatus: award !== null && award.revokeQuantity > 0 && (existing?.rewardId || award.retainedQuantity > 0)
      ? "pending" : existing?.reversalStatus ?? "none",
  };
}

function receiptDecision({ existing, proposed }: { existing: ReferralPaymentReceipt | undefined; proposed: ReferralPaymentDecision }): ReferralPaymentDecision {
  let decision = proposed;
  if (existing?.originalAward && hasAward(decision)
    && (existing.originalAward.originalQuantity !== decision.award.originalQuantity
      || existing.originalAward.originalEligibleMinor !== decision.award.originalEligibleMinor
      || existing.cumulativeRevokeQuantity > decision.award.revokeQuantity)) {
    decision = { status: "review", code: "refund_regression" };
  }
  if (existing?.originalAward && decision.status === "ineligible") {
    decision = { status: "review", code: "unknown_amount" };
  }
  return decision;
}

async function reviewReceipt({ receipt, decision, ports }: {
  receipt: ReferralPaymentReceipt; decision: ReferralPaymentDecision; ports: ReferralPaymentPorts;
}): Promise<ReferralPaymentReceipt | null> {
  if (!receipt.rewardId && receipt.admissionAttempted) {
    const original = await ports.findAward({ identity: receipt.identity });
    if (original) {
      const linked = { ...receipt, rewardId: original.rewardId, updatedAt: ports.now(), version: receipt.version + 1 };
      if (!await ports.saveReceipt({ receipt: linked, expectedVersion: receipt.version })) {
        await ports.holdAward(original);
        return ports.getReceipt({ identity: receipt.identity });
      }
      receipt = linked;
    }
  }
  if (receipt.rewardId && decision.status === "review") {
    await ports.holdAward({ rewardId: receipt.rewardId });
  }
  return receipt;
}

async function applyAward({ receipt, decision, ports }: {
  receipt: ReferralPaymentReceipt; decision: Extract<ReferralPaymentDecision, { award: unknown }>; ports: ReferralPaymentPorts;
}): Promise<ReferralPaymentReceipt | null> {
  if (!receipt.rewardId && receipt.admissionAttempted) {
    const admitted = await ports.admitAward({ enrollment: receipt.enrollment, award: decision.award, receiptVersion: receipt.version });
    if (!admitted.ok) {
      const refused: ReferralPaymentReceipt = { ...receipt, decision: { status: "review", code: "admission_refused" },
        admissionFailure: admitted.failure, updatedAt: ports.now(), version: receipt.version + 1 };
      if (!await ports.saveReceipt({ receipt: refused, expectedVersion: receipt.version })) {
        return ports.getReceipt({ identity: receipt.identity });
      }
      return refused;
    }
    const linked = { ...receipt, rewardId: admitted.rewardId, updatedAt: ports.now(), version: receipt.version + 1 };
    if (!await ports.saveReceipt({ receipt: linked, expectedVersion: receipt.version })) {
      return ports.getReceipt({ identity: receipt.identity });
    }
    receipt = linked;
  }
  if (receipt.rewardId && decision.award.revokeQuantity > 0) {
    const reversal = await ports.reverseAward({ rewardId: receipt.rewardId,
      originalQuantity: decision.award.originalQuantity, cumulativeRevokeQuantity: decision.award.revokeQuantity,
      evidenceId: decision.award.evidenceId,
      requestKey: canonical([receipt.identity, "refund", decision.award.revokeQuantity, decision.award.evidenceId]),
    });
    const reversed = { ...receipt, reversalStatus: reversal.status, updatedAt: ports.now(), version: receipt.version + 1 };
    if (!await ports.saveReceipt({ receipt: reversed, expectedVersion: receipt.version })) {
      return ports.getReceipt({ identity: receipt.identity });
    }
    receipt = reversed;
  }
  return receipt;
}

async function evaluate({ enrollment, canonicalPaymentId, ports }: {
  enrollment: ReferralPaymentEnrollment; canonicalPaymentId: string; ports: ReferralPaymentPorts;
}): Promise<{ selection: ReferralPaymentSelection; previous: ReferralPaymentReceipt[] }> {
  const [history, previous] = await Promise.all([
    ports.getHistory({ enrollment, canonicalPaymentId }), ports.listReceipts({ enrollmentId: enrollment.enrollmentId }),
  ]);
  return { selection: selectReferralPayment({ enrollment, canonicalPaymentId, history, previous, now: ports.now() }), previous };
}

function hasAward(decision: ReferralPaymentDecision): decision is Extract<ReferralPaymentDecision, { award: unknown }> {
  return decision.status === "eligible" || decision.status === "waiting";
}
