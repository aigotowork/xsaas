/** @aiPurpose Admit trusted Promotion commands through an injected atomic repo and explicit configuration. */
import "server-only";
import { validateReferralPaymentReward } from "../referral-payments/policy";
import { planRewardOccurrences } from "../rewards/planning";
import { promotionAdmissionKey, selectPromotionClaim, validPromotionClaimInput } from "./policy";
import { commandParameters } from "./parameters";
import type { AdmissionContext, AdmissionInput, AdmissionPlan, ClaimEnrollment, PromotionClaimsDependencies } from "./ports";
import type { PromotionClaimsService, PromotionClaimReceipt, PromotionFailureCode, PromotionResult, PromotionRule } from "../contracts";

const MAX_ADMISSION_ATTEMPTS = 3;

export function createPromotionClaimsService({ repo, admissionsEnabled, now, newId }: PromotionClaimsDependencies): PromotionClaimsService {
  async function replay(input: AdmissionInput): Promise<PromotionResult<PromotionClaimReceipt> | null> {
    const prior = await repo.findRequest({ actorUserId: input.actor.userId, requestKey: input.requestKey });
    if (!prior) {
      return null;
    }
    return prior.parameters === commandParameters(input) ? { ok: true, value: await repo.readReceipt({ claim: prior.claim, replayed: true }) } : failure("request_conflict");
  }
  async function prepare({ input, claimId, timestamp }: { input: AdmissionInput; claimId: string; timestamp: number }): Promise<PromotionResult<AdmissionPlan>> {
    if (!validPromotionClaimInput(input)) {
      return failure("invalid_input");
    }
    const context = await admissionContext(input);
    if (!context.ok) {
      return context;
    }
    const { enrollment, revision, rule, state } = context.value;
    const factHold = await paymentFactHold({ input, context: context.value });
    if (!factHold.ok) {
      return factHold;
    }
    const terms = admissionOccurrences({ input, context: context.value, claimId, timestamp });
    if (!terms.ok) {
      return terms;
    }
    const { occurrences, budgetUnits, fromFact } = terms.value;
    const usage = await repo.readUsage({ input, rule });
    const latestClaim = rule.checkIn?.kind === "rolling" ? await repo.readLatest(input) : null;
    // First-verification snapshotting admits enrollment; claim recovery only reserves its bounded effects.
    const committedTerms = !!enrollment;
    const decision = selectPromotionClaim({ input, revision, state: committedTerms ? "active" : state,
      usage, enabled: committedTerms || await admissionsEnabled(), budgetUnits, eligibilityAt: enrollment?.startsAt ?? timestamp,
      latestClaim, enrolledTarget: !!enrollment, alreadyClaimed: !!usage.alreadyClaimed });
    const codeFailure = await repo.codeFailure({ input, rule, timestamp });
    if (codeFailure) {
      return { ok: false, error: codeFailure };
    }
    return { ok: true, value: { input, revision, rule, state, enrollment, decision, occurrences, budgetUnits, committedTerms,
      isPaymentFact: fromFact, initialRewardHold: factHold.value, timestamp } };
  }

  async function admissionContext(input: AdmissionInput): Promise<PromotionResult<AdmissionContext>> {
    const loaded = await repo.readContext(input);
    if (!loaded.ok) {
      return loaded;
    }
    const { enrollment, revision, state } = loaded.value;
    const rule = revision.rules.find((candidate) => candidate.key === input.ruleKey);
    if (!rule) {
      return failure("not_found");
    }
    if (!validRuleSource({ rule, input, enrollment })) {
      return failure("not_eligible");
    }
    return { ok: true, value: { enrollment, revision, rule, state } };
  }

  async function paymentFactHold({ input, context }: {
    input: AdmissionInput; context: AdmissionContext;
  }): Promise<PromotionResult<boolean>> {
    const { enrollment, rule, revision } = context;
    if (!("reward" in input)) {
      return rule.kind === "referral_payment" ? failure("not_eligible") : { ok: true, value: false };
    }
    if (!enrollment || rule.kind !== "referral_payment" || !rule.referralPayment
      || !Number.isSafeInteger(input.sourceOccurredAt) || input.sourceOccurredAt < enrollment.startsAt
      || enrollment.paymentsUntil === null || input.sourceOccurredAt >= enrollment.paymentsUntil
      || !validateReferralPaymentReward({ rule: rule.referralPayment, reward: input.reward })) {
      return failure("invalid_input");
    }
    if (!input.factAuthorization?.receiptIdentity || !Number.isSafeInteger(input.factAuthorization.receiptVersion)
      || input.factAuthorization.receiptVersion < 1) {
      return failure("invalid_input");
    }
    const held = await repo.readFactHold({ input, revision: revision.revision });
    return held === null ? failure("revision_conflict") : { ok: true, value: held };
  }

  async function admit(input: AdmissionInput): Promise<PromotionResult<PromotionClaimReceipt>> {
    if (!validPromotionClaimInput(input)) {
      return failure("invalid_input");
    }
    for (let attempt = 0; attempt < MAX_ADMISSION_ATTEMPTS; attempt++) {
      const prior = await replay(input);
      if (prior) {
        return prior;
      }
      const timestamp = input.now ?? now();
      const claimId = newId();
      const prepared = await prepare({ input, claimId, timestamp });
      if (!prepared.ok) {
        return prepared;
      }
      const plan = prepared.value;
      if (!plan.decision.eligible) {
        return { ok: false, error: plan.decision.failure ?? { code: "not_eligible" } };
      }
      const committed = await commitAdmission({ input, plan, claimId });
      if (committed) {
        return committed;
      }
    }
    return explainAdmissionConflict(input);
  }

  async function commitAdmission({ input, plan, claimId }: {
    input: AdmissionInput; plan: AdmissionPlan; claimId: string;
  }): Promise<PromotionResult<PromotionClaimReceipt> | null> {
    try {
      if (await repo.commit({ plan, claimId })) {
        const committed = await repo.getMine({ actor: input.actor, claimId });
        if (!committed) {
          throw new Error("promotion_claim_missing_after_commit");
        }
        return { ok: true, value: { ...committed, replayed: false } };
      }
    } catch (error) {
      if (!isClaimConflict(error)) {
        throw error;
      }
    }
    return null;
  }

  async function explainAdmissionConflict(input: AdmissionInput): Promise<PromotionResult<PromotionClaimReceipt>> {
    const prior = await replay(input);
    if (prior) {
      return prior;
    }
    const prepared = await prepare({ input, claimId: newId(), timestamp: input.now ?? now() });
    if (!prepared.ok) {
      return prepared;
    }
    const duplicate = await repo.hasAdmission({ admissionKey: promotionAdmissionKey({ input, rule: prepared.value.rule }) });
    return duplicate ? failure("already_claimed") : prepared.value.decision.failure
      ? { ok: false, error: prepared.value.decision.failure } : failure("revision_conflict");
  }

  return {
    async preview(input) {
      const prepared = await prepare({ input, claimId: "preview", timestamp: input.now ?? now() });
      if (!prepared.ok) {
        return prepared;
      }
      return { ok: true, value: prepared.value.decision };
    },
    claim: admit,
    claimFromFact: admit,
    getMine: repo.getMine,
    listMine: repo.listMine,
    getLatestForRule: repo.getLatestForRule,
  };
}

function admissionOccurrences({ input, context, claimId, timestamp }: {
  input: AdmissionInput; context: AdmissionContext; claimId: string; timestamp: number;
}): PromotionResult<{ occurrences: AdmissionPlan["occurrences"]; budgetUnits: number; fromFact: boolean }> {
  const { enrollment, rule } = context;
  const fromFact = "reward" in input;
  const anchor = fromFact ? input.sourceOccurredAt : enrollment?.startsAt ?? timestamp;
  const terms = fromFact ? input.reward : rule.reward;
  const occurrences = terms ? planRewardOccurrences({ claimId, reward: terms, schedule: fromFact ? undefined : rule.schedule, anchor }) : [];
  if (terms && !occurrences.length) {
    return failure("not_eligible");
  }
  const budgetUnits = occurrences.reduce((total, item) => total + item.budgetUnits, 0);
  return { ok: true, value: { occurrences, budgetUnits, fromFact } };
}

function validRuleSource({ rule, input, enrollment }: { rule: PromotionRule; input: AdmissionInput; enrollment: ClaimEnrollment | null }): boolean {
  switch (rule.kind) {
    case "onboarding":
      return !!enrollment && ["onboarding", "verification"].includes(input.source.kind) && input.source.sourceId === enrollment.sourceId;
    case "referral_registration":
      return !!enrollment && input.source.kind === "referral_registration" && input.source.sourceId === enrollment.sourceId;
    case "referral_payment":
      return !!enrollment && input.source.kind === "payment" && "reward" in input;
    case "check_in":
      return input.source.kind === "check_in";
    case "redeem_package":
      return input.source.kind === "redemption" && !!input.codeId;
    case "checkout_discount":
      return false;
  }
}

function failure<T>(code: PromotionFailureCode): PromotionResult<T> {
  return { ok: false, error: { code } };
}

function isClaimConflict(error: unknown): boolean {
  let cause: unknown = error;
  for (let depth = 0; cause && depth < 6; depth++) {
    const message = cause instanceof Error ? cause.message : String(cause);
    if (/UNIQUE constraint failed: promotion_(claim|reward)\./u.test(message)) {
      return true;
    }
    cause = cause instanceof Error ? cause.cause : null;
  }
  return false;
}
