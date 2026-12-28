/** @aiPurpose Persist bounded code batches and route trusted redemptions through atomic core admission. */
import "server-only";

import type { PromotionResult } from "../contracts";
import { createPromotionCodeBatchRequestSchema, previewPromotionCodeSchema, redeemPromotionCodeSchema, type CreatePromotionCodeBatchCommand, type RedeemPromotionCodeCommand } from "@xsaas/saas-server/modules/promotion/schemas/code.ts";
import { promotionCodeBatchFailure, promotionCodeBatchReplayFailure, promotionCodeClaimInput } from "./policy";
import type { PromotionCode, PromotionCodeBatch, PromotionCodeBatchReceipt, PromotionCodesService } from "./contracts";

import type { PromotionCodesDependencies } from "./ports";

export function createPromotionCodesService({ repo, claims, now, newId }: PromotionCodesDependencies): PromotionCodesService {
  async function recover({ actorUserId, command }: {
    actorUserId: string;
    command: CreatePromotionCodeBatchCommand;
  }): Promise<PromotionResult<PromotionCodeBatchReceipt> | null> {
    const receipt = await repo.findIssuance({ actorUserId, command });
    if (!receipt) {
      return null;
    }
    const error = promotionCodeBatchReplayFailure({ command, receipt });
    return error ? { ok: false, error } : { ok: true, value: receipt };
  }

  return {
    async createBatch(input) {
      const parsed = createPromotionCodeBatchRequestSchema.safeParse(input);
      if (!parsed.success) {
        return invalidInput();
      }
      const { actorUserId, command } = parsed.data;
      const prior = await recover({ actorUserId, command });
      if (prior) {
        return prior;
      }
      const released = await repo.getReleased({ campaignId: command.campaignId });
      const failure = promotionCodeBatchFailure({ input: command, revision: released });
      if (failure) {
        return { ok: false, error: failure };
      }
      const createdAt = command.now ?? now();
      const batch: PromotionCodeBatch = {
        batchId: newId(), campaignId: command.campaignId, ruleKey: command.ruleKey,
        label: command.label, count: command.count, maximumClaims: command.batchMaximumClaims, disabledAt: null, createdAt,
      };
      const generated: PromotionCode[] = Array.from({ length: batch.count }, () => ({
        codeId: newId(), batchId: batch.batchId, campaignId: batch.campaignId, ruleKey: batch.ruleKey,
        code: newId(), maximumClaims: command.maximumClaims, maximumUserClaims: command.maximumUserClaims,
        startsAt: command.startsAt, endsAt: command.endsAt, disabledAt: null, createdAt,
      }));
      // Each code stays below D1's bound-parameter limit; the one batch rolls back on any failed insert.
      try {
        await repo.issueAtomically({ actorUserId, requestKey: command.requestKey, batch, codes: generated });
      } catch (error) {
        const winner = await recover({ actorUserId, command });
        if (winner) {
          return winner;
        }
        throw error;
      }
      const committed = await recover({ actorUserId, command });
      if (!committed) {
        throw new Error("promotion_issuance_missing_after_commit");
      }
      return committed;
    },

    getBatch: repo.getBatch,
    getCode: repo.getCode,
    listBatches: repo.listBatches,
    listCodes: repo.listCodes,
    disableBatch: repo.disableBatch,
    disableCode: repo.disableCode,

    async preview(input) {
      const parsed = previewPromotionCodeSchema.safeParse({ code: input.code, now: input.now });
      if (!parsed.success) {
        return invalidInput();
      }
      const code = await repo.findCode({ code: parsed.data.code });
      if (!code) {
        return notFound();
      }
      return claims.preview(promotionCodeClaimInput({ input: { ...parsed.data, actor: input.actor }, code, requestKey: `preview:${code.codeId}` }));
    },

    async redeem(input) {
      const parsed = redeemPromotionCodeSchema.safeParse({ code: input.code, requestKey: input.requestKey, now: input.now });
      if (!parsed.success) {
        return invalidInput();
      }
      const command: RedeemPromotionCodeCommand = parsed.data;
      const code = await repo.findCode({ code: command.code });
      if (!code) {
        return notFound();
      }
      return claims.claim(promotionCodeClaimInput({ input: { ...command, actor: input.actor }, code, requestKey: command.requestKey }));
    },
  };
}

function invalidInput(): PromotionResult<never> {
  return { ok: false, error: { code: "invalid_input" } };
}

function notFound(): PromotionResult<never> {
  return { ok: false, error: { code: "not_found" } };
}
