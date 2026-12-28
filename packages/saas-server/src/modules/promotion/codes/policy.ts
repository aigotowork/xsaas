/** @aiPurpose Bound code issuance and derive stable redemption commands without effects. */
import type { CampaignRevision, PromotionClaimInput, PromotionFailure } from "../contracts";
import { createPromotionCodeBatchSchema } from "@xsaas/saas-server/modules/promotion/schemas/code.ts";
import type { CreatePromotionCodeBatchInput, PreviewPromotionCodeInput, PromotionCodeBatchReceipt } from "./contracts";

/** @aiPurpose Select valid issuance terms for a released package-redemption rule. @aiUsage This controls issuance only; claims core owns runtime admission and all counters. */
export function promotionCodeBatchFailure({ input, revision }: {
  input: CreatePromotionCodeBatchInput;
  revision: CampaignRevision | null;
}): PromotionFailure | undefined {
  if (!revision) {
    return { code: "not_found" };
  }
  const rule = revision.rules.find((candidate) => candidate.key === input.ruleKey);
  if (revision.campaignId !== input.campaignId || rule?.kind !== "redeem_package" || !rule.reward) {
    return { code: "not_eligible" };
  }
  if (input.startsAt < revision.startsAt || input.endsAt > revision.endsAt) {
    return { code: "invalid_input" };
  }
  return undefined;
}

/** @aiPurpose Compare an original bounded issuance receipt with normalized retry terms. @aiUsage Incomplete or heterogeneous stored codes never authorize replacement generation. */
export function promotionCodeBatchReplayFailure({ command, receipt }: {
  command: CreatePromotionCodeBatchInput;
  receipt: PromotionCodeBatchReceipt;
}): PromotionFailure | undefined {
  const { batch, codes } = receipt;
  const first = codes[0];
  if (!createPromotionCodeBatchSchema.shape.count.safeParse(batch.count).success
    || codes.length !== batch.count || !first || codes.some((code) => code.batchId !== batch.batchId
      || code.campaignId !== batch.campaignId || code.ruleKey !== batch.ruleKey
      || code.maximumClaims !== first.maximumClaims || code.maximumUserClaims !== first.maximumUserClaims
      || code.startsAt !== first.startsAt || code.endsAt !== first.endsAt)) {
    return { code: "not_ready" };
  }
  const original = createPromotionCodeBatchSchema.safeParse({
    requestKey: command.requestKey, campaignId: batch.campaignId, ruleKey: batch.ruleKey, label: batch.label,
    count: batch.count, batchMaximumClaims: batch.maximumClaims, maximumClaims: first.maximumClaims,
    maximumUserClaims: first.maximumUserClaims, startsAt: first.startsAt, endsAt: first.endsAt,
  });
  if (!original.success) {
    return { code: "not_ready" };
  }
  return batchParameters(command) === batchParameters(original.data) ? undefined : { code: "request_conflict" };
}

/** @aiPurpose Derive a personal redemption command with request-scoped business uniqueness. @aiUsage A different request may use another per-user allowance; a retry keeps codeId and requestKey unchanged. */
export function promotionCodeClaimInput({ input, code, requestKey }: {
  input: PreviewPromotionCodeInput;
  code: { codeId: string; campaignId: string; ruleKey: string };
  requestKey: string;
}): PromotionClaimInput {
  return {
    actor: input.actor,
    target: { userId: input.actor.userId, workspaceId: input.actor.personalWorkspaceId },
    campaignId: code.campaignId, ruleKey: code.ruleKey, codeId: code.codeId,
    source: { kind: "redemption", sourceId: `${code.codeId}:${requestKey}` },
    requestKey, periodKey: "redemption", ...(input.now === undefined ? {} : { now: input.now }),
  };
}

function batchParameters(input: CreatePromotionCodeBatchInput): string {
  return JSON.stringify([input.campaignId, input.ruleKey, input.label, input.count, input.batchMaximumClaims,
    input.maximumClaims, input.maximumUserClaims, input.startsAt, input.endsAt]);
}
