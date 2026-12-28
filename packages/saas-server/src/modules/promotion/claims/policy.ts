/** @aiPurpose One pure qualification policy shared by preview and atomic claim planning. */
import type { CampaignRevision, CampaignState, PromotionClaimInput, PromotionConditions, PromotionDecision, PromotionFailure, PromotionRule, PromotionUsage } from "../contracts";
import { ID_MAX_LENGTH } from "@xsaas/app/config/constants.ts";

const MAX_SOURCE_ID_LENGTH = ID_MAX_LENGTH * 4;

/** @aiPurpose Decide eligibility without effects. @aiUsage Caller must repeat limits in its D1 conditional write. */
export function selectPromotionClaim({ input, revision, state, usage, enabled, budgetUnits, eligibilityAt, latestClaim, enrolledTarget = false, alreadyClaimed = false }: {
  input: PromotionClaimInput;
  revision: CampaignRevision;
  state: CampaignState;
  usage: PromotionUsage;
  enabled: boolean;
  budgetUnits: number;
  eligibilityAt: number;
  latestClaim?: { claimId: string; createdAt: number } | null;
  enrolledTarget?: boolean;
  alreadyClaimed?: boolean;
}): PromotionDecision {
  const rule = revision.rules.find((candidate) => candidate.key === input.ruleKey);
  if (!rule) {
    throw new Error("promotion_rule_not_found");
  }
  const failure = qualificationFailure({ input, revision, state, usage, enabled, budgetUnits, eligibilityAt, rule, latestClaim, enrolledTarget, alreadyClaimed });
  return { eligible: !failure, ...(failure ? { failure } : {}), revision, rule, usage };
}

/** @aiPurpose Revision-independent business uniqueness. @aiUsage Never add campaignRevision to this identity. */
export function promotionAdmissionKey({ input, rule }: { input: PromotionClaimInput; rule: PromotionRule }): string {
  const source = rule.kind === "check_in" ? input.periodKey
    : rule.kind === "onboarding" ? input.actor.userId : [input.source.kind, input.source.sourceId];
  return JSON.stringify([input.campaignId, rule.key, input.actor.userId, input.target.userId, source]);
}

/** @aiPurpose Compare immutable command parameters independently of property order and transient auth/time facts. @aiUsage Retry timestamps and verification flags do not change the original command. */
export function promotionClaimParameters(input: PromotionClaimInput): string {
  return JSON.stringify([input.campaignId, input.ruleKey, input.actor.userId, input.target.userId,
    input.target.workspaceId, input.target.resource ?? null, input.source.kind, input.source.sourceId,
    input.periodKey, input.enrollmentId ?? null, input.codeId ?? null, input.previousClaimId ?? null,
    input.productRef?.id ?? null, input.productRef?.revision ?? null, input.registeredAt ?? null]);
}

/** @aiPurpose Bound identities before database work. @aiUsage Shared by preview and claim transport-neutral adapters. */
export function validPromotionClaimInput(input: PromotionClaimInput): boolean {
  return [input.campaignId, input.ruleKey, input.actor.userId, input.actor.personalWorkspaceId,
    input.target.userId, input.target.workspaceId, input.requestKey, input.periodKey]
    .every((value) => typeof value === "string" && value.length > 0 && value.length <= ID_MAX_LENGTH)
    && typeof input.source.sourceId === "string" && input.source.sourceId.length > 0 && input.source.sourceId.length <= MAX_SOURCE_ID_LENGTH
    && ["verification", "referral_registration", "payment", "check_in", "redemption", "onboarding"].includes(input.source.kind)
    && [input.enrollmentId, input.codeId].every((value) => value === undefined || (value.length > 0 && value.length <= ID_MAX_LENGTH))
    && (input.previousClaimId === undefined || input.previousClaimId === null || (input.previousClaimId.length > 0 && input.previousClaimId.length <= ID_MAX_LENGTH))
    && (input.now === undefined || (Number.isSafeInteger(input.now) && input.now >= 0));
}

/** @aiPurpose Shared registration/product conditions for offer composition and admission. @aiUsage Missing trusted facts fail a condition rather than becoming permissive defaults. */
export function promotionConditionsFailure({ conditions, registeredAt, productRef }: {
  conditions: PromotionConditions;
  registeredAt?: PromotionClaimInput["registeredAt"];
  productRef?: PromotionClaimInput["productRef"];
}): PromotionFailure | undefined {
  if ((conditions.registeredAfter !== undefined || conditions.registeredBefore !== undefined)
    && (registeredAt === undefined || !Number.isSafeInteger(registeredAt) || registeredAt < 0
      || (conditions.registeredAfter !== undefined && registeredAt < conditions.registeredAfter)
      || (conditions.registeredBefore !== undefined && registeredAt >= conditions.registeredBefore))) {
    return { code: "not_eligible" };
  }
  if (conditions.productRefs?.length && !conditions.productRefs.some((ref) => ref.id === productRef?.id && ref.revision === productRef?.revision)) {
    return { code: "not_eligible" };
  }
  return undefined;
}

function qualificationFailure(context: QualificationContext): PromotionFailure | undefined {
  const { input, rule } = context;
  return actorQualificationFailure(context) ?? campaignQualificationFailure(context)
    // Frozen registration facts take precedence; live account facts stay outside immutable command identity.
    ?? promotionConditionsFailure({ conditions: rule.conditions, registeredAt: input.registeredAt ?? input.actor.registeredAt, productRef: input.productRef })
    ?? rollingQualificationFailure(context) ?? usageQualificationFailure(context);
}

function actorQualificationFailure({ input, rule, enabled, enrolledTarget, alreadyClaimed }: QualificationContext): PromotionFailure | undefined {
  if (input.actor.suspended) {
    return { code: "suspended" };
  }
  if (!enabled) {
    return { code: "disabled" };
  }
  if (rule.conditions.verifiedOnly && !input.actor.verified) {
    return { code: "unverified" };
  }
  if (input.target.resource || (!enrolledTarget && (input.target.userId !== input.actor.userId || input.target.workspaceId !== input.actor.personalWorkspaceId))) {
    return { code: "target_mismatch" };
  }
  if (alreadyClaimed) {
    return { code: "already_claimed" };
  }
  return undefined;
}

function campaignQualificationFailure({ state, eligibilityAt, revision }: QualificationContext): PromotionFailure | undefined {
  if (state === "ended") {
    return { code: "ended" };
  }
  if (state !== "active") {
    return { code: "not_active" };
  }
  if (eligibilityAt < revision.startsAt) {
    return { code: "not_started", retryAt: revision.startsAt };
  }
  if (eligibilityAt >= revision.endsAt) {
    return { code: "ended" };
  }
  return undefined;
}

function rollingQualificationFailure({ input, rule, latestClaim, eligibilityAt }: QualificationContext): PromotionFailure | undefined {
  if (rule.checkIn?.kind === "rolling") {
    if (input.previousClaimId === undefined) {
      return { code: "invalid_input" };
    }
    if ((latestClaim?.claimId ?? null) !== input.previousClaimId) {
      return { code: "already_claimed" };
    }
    const nextAt = latestClaim ? latestClaim.createdAt + rule.checkIn.intervalSeconds * 1000 : 0;
    if (eligibilityAt < nextAt) {
      return { code: "not_started", retryAt: nextAt };
    }
  }
  return undefined;
}

function usageQualificationFailure({ usage, revision, budgetUnits }: QualificationContext): PromotionFailure | undefined {
  if (usage.campaignClaims >= revision.limits.campaignClaims || usage.userClaims >= revision.limits.userClaims
    || usage.userPeriodClaims >= revision.limits.userPeriodClaims) {
    return { code: "limit_reached" };
  }
  if (!Number.isSafeInteger(budgetUnits) || budgetUnits < 0 || budgetUnits > revision.limits.budgetUnits - usage.budgetUnits) {
    return { code: "budget_exhausted" };
  }
  return undefined;
}

interface QualificationContext {
  input: PromotionClaimInput; revision: CampaignRevision; rule: PromotionRule; state: CampaignState;
  usage: PromotionUsage; enabled: boolean; budgetUnits: number; eligibilityAt: number;
  latestClaim?: { claimId: string; createdAt: number } | null;
  enrolledTarget: boolean;
  alreadyClaimed: boolean;
}
