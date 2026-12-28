/** @aiPurpose Deliver durable Promotion rewards through native Billing and expose safe original-source history. */
import "server-only";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import type { PromotionActor } from "../contracts";
import type { PromotionRewardReversal, PromotionRewardReversalResult, PromotionRewardSummary, PromotionRewardsService } from "./contracts";
import type { PromotionRewardsDependencies, StoredPromotionReward, RewardListInput } from "./ports";
import { rewardAssetState, rewardDeliveryState, type RewardAsset } from "./projection";
import { PERMANENT_HOLD_ERRORS } from "./attempts";

const RETRY_DELAY_MS = 60_000;
const RECOVERY_LIMIT = 50;

/** @aiPurpose Execute original reward promises using injected storage, Billing and asset observation. */
export function createPromotionRewardsService({ repo, billing: effects, assets, now }: PromotionRewardsDependencies): PromotionRewardsService {
  const read = (rewardId: string) => repo.read({ rewardId });

  async function summarize(rows: StoredPromotionReward[]): Promise<PromotionRewardSummary[]> {
    if (rows.length === 0) {
      return [];
    }
    const sourceAssets = await assets.read({ rewardIds: rows.map((row) => row.rewardId) });
    const bySource = new Map<string, RewardAsset[]>();
    for (const asset of sourceAssets) {
      const list = bySource.get(asset.sourceId) ?? [];
      list.push({ ...asset, reversed: asset.reversed ?? 0 });
      bySource.set(asset.sourceId, list);
    }
    const timestamp = now();
    return rows.map((row) => ({ rewardId: row.rewardId, campaignId: row.campaignId, campaignRevision: row.campaignRevision,
      ruleKey: row.ruleKey, occurrence: row.occurrence, packageRef: { id: row.packageId, revision: row.packageRevision },
      quantity: row.quantity, startsAt: row.startsAt, expiresAt: row.expiresAt, status: row.status,
      fulfillmentIds: row.fulfillmentIds, ...rewardAssetState({ status: row.status, assets: bySource.get(row.rewardId) ?? [], now: timestamp }) }));
  }

  async function getMine({ actor, rewardId }: { actor: PromotionActor; rewardId: string }) {
    const row = await repo.readMine({ actor, rewardId });
    return row ? (await summarize([row]))[0] : null;
  }

  async function list(input: RewardListInput) {
    const page = await repo.list(input);
    return { items: await summarize(page.items), nextCursor: page.nextCursor };
  }

  async function fulfill({ rewardId }: { rewardId: string }): Promise<PromotionRewardSummary | null> {
    const row = await read(rewardId);
    if (!row) {
      return null;
    }
    const timestamp = now();
    if (row.status === "succeeded" || row.status === "canceled" || row.startsAt > timestamp
      || PERMANENT_HOLD_ERRORS.some((error) => error === row.lastError)) {
      return (await summarize([row]))[0];
    }
    const recipientReady = await assets.recipientReady({ workspaceId: row.workspaceId, expectedUserId: row.targetUserId, now: timestamp });
    if (!recipientReady) {
      await repo.recipientUnavailable({ rewardId, now: timestamp, retryAt: timestamp + RETRY_DELAY_MS });
      const current = await read(rewardId);
      return current ? (await summarize([current]))[0] : null;
    }
    const attempt = await repo.beginAttempt({ rewardId, now: timestamp, retryAt: timestamp + RETRY_DELAY_MS });
    if (attempt) {
      await fulfillAttempt({ row, attemptCount: attempt.attemptCount, timestamp });
    }

    const current = await read(rewardId);
    return current ? (await summarize([current]))[0] : null;
  }

  async function fulfillAttempt({ row, attemptCount, timestamp }: {
    row: StoredPromotionReward; attemptCount: number; timestamp: number;
  }): Promise<void> {
    const rewardId = row.rewardId;
    try {
      const result = await effects.grant({ source: { kind: "promotion", rewardId }, target: { workspaceId: row.workspaceId },
        packageRef: { id: row.packageId, revision: row.packageRevision }, quantity: row.quantity,
        startsAt: row.startsAt, expiresAt: row.expiresAt });
      const status = rewardDeliveryState(result.fulfillments);
      await repo.finishAttempt({ rewardId, attemptCount, status,
        fulfillmentIds: result.fulfillments.map((item) => item.id),
        lastError: result.fulfillments.find((item) => item.code)?.code ?? (result.fulfillments.length === 0 ? "empty_fulfillment" : null),
        now: timestamp, retryAt: timestamp + RETRY_DELAY_MS });
    } catch (error) {
      await repo.finishAttempt({ rewardId, attemptCount, ...failedAttempt(error),
        now: timestamp, retryAt: timestamp + RETRY_DELAY_MS });
    }
  }

  async function cancel({ rewardId }: { rewardId: string }) {
    const row = await read(rewardId);
    if (!row) {
      return { reward: null, requiresReview: false };
    }
    const timestamp = now();
    // The durable cancellation decision precedes Billing closure; recovery repeats that closure after a crash.
    await repo.cancel({ rewardId, canceledAt: row.canceledAt ?? timestamp, now: timestamp, retryAt: timestamp + RETRY_DELAY_MS });
    const result = await effects.revoke({ source: { kind: "promotion", rewardId }, target: { workspaceId: row.workspaceId } });
    await repo.recordRevocation({ rewardId, fulfillmentIds: result.fulfillments.map((item) => item.id), requiresReview: result.requiresReview, now: timestamp });
    const current = await read(rewardId);
    return { reward: current ? (await summarize([current]))[0] : null, requiresReview: result.requiresReview };
  }

  async function hold({ rewardId }: { rewardId: string }): Promise<PromotionRewardSummary | null> {
    const row = await read(rewardId);
    if (!row) {
      return null;
    }
    if (row.status === "canceled") {
      return (await summarize([row]))[0];
    }
    const timestamp = now();
    await repo.hold({ rewardId, now: timestamp, retryAt: timestamp + RETRY_DELAY_MS });
    const result = await effects.hold({ source: { kind: "promotion", rewardId }, target: { workspaceId: row.workspaceId } });
    await repo.recordHold({ rewardId, fulfillmentIds: result.fulfillments.map((item) => item.id), now: timestamp });
    const current = await read(rewardId);
    return current ? (await summarize([current]))[0] : null;
  }

  async function reverse(input: PromotionRewardReversal): Promise<PromotionRewardReversalResult> {
    const row = await read(input.rewardId);
    if (!row) {
      return { status: "review", reward: null };
    }
    assertReversalInput({ input, row });
    if (row.status === "canceled" || input.cumulativeRevokeQuantity === row.quantity) {
      const result = await cancel({ rewardId: row.rewardId });
      return { status: result.requiresReview ? "review" : "succeeded", reward: result.reward };
    }
    if (input.cumulativeRevokeQuantity === 0) {
      return { status: "succeeded", reward: (await summarize([row]))[0] };
    }
    if (row.status !== "succeeded") {
      await hold({ rewardId: row.rewardId });
    }
    return reverseSourceReward({ row, input });
  }

  async function reverseSourceReward({ row, input }: { row: StoredPromotionReward; input: PromotionRewardReversal }): Promise<PromotionRewardReversalResult> {
    try {
      const reversal = await effects.reverse({ source: { kind: "promotion", rewardId: row.rewardId }, target: { workspaceId: row.workspaceId },
        originalQuantity: row.quantity, cumulativeQuantity: input.cumulativeRevokeQuantity, requestKey: input.requestKey, evidenceId: input.evidenceId });
      if (reversal.requiresReview && (reversal.code === "source_incomplete" || reversal.code === "unsupported_effects")) {
        await hold({ rewardId: row.rewardId });
      }
      const current = await read(row.rewardId);
      return { status: reversal.requiresReview ? "review" : "succeeded", reversal,
        reward: current ? (await summarize([current]))[0] : null };
    } catch (error) {
      if (!(error instanceof ActionError) || error.message !== "source_not_found") {
        throw error;
      }
      const reward = await hold({ rewardId: row.rewardId });
      return { status: "review", reward };
    }
  }

  async function recover({ limit = RECOVERY_LIMIT }: { limit?: number } = {}) {
    const timestamp = now();
    const pageSize = Math.min(RECOVERY_LIMIT, Math.max(1, Math.floor(limit)));
    if (!Number.isSafeInteger(pageSize)) {
      throw new Error("promotion_invalid_page");
    }
    const rows = await repo.listDue({ now: timestamp, limit: pageSize });
    const result = { examined: rows.length, succeeded: 0, pending: 0, blocked: 0, canceled: 0 };
    for (const row of rows) {
      try {
        const reward = row.status === "canceled" ? (await cancel({ rewardId: row.rewardId })).reward
          : row.status === "blocked" ? await hold({ rewardId: row.rewardId }) : await fulfill({ rewardId: row.rewardId });
        if (reward?.status === "succeeded") {
          result.succeeded++;
        } else if (reward?.status === "blocked") {
          result.blocked++;
        } else if (reward?.status === "canceled") {
          result.canceled++;
        } else {
          result.pending++;
        }
      } catch {
        result.pending++;
      }
    }
    return result;
  }

  return { getMine, listMine: ({ actor, page }) => list({ targetUserId: actor.userId, workspaceId: actor.personalWorkspaceId, page }),
    list, fulfill, retry: fulfill, hold, reverse, cancel, recover };
}

function failedAttempt(error: unknown): { status: "canceled" | "blocked" | "pending"; lastError: string } {
  const sourceCanceled = error instanceof ActionError && error.message === "source_canceled";
  const sourceHeld = error instanceof ActionError && error.message === "source_held";
  const blocked = error instanceof ActionError || (error instanceof Error && error.message.startsWith("catalog_"));
  return {
    status: sourceCanceled ? "canceled" : blocked ? "blocked" : "pending",
    lastError: sourceHeld ? "source_held" : error instanceof ActionError ? error.code : blocked ? "rule_missing" : "storage_unavailable",
  };
}

function assertReversalInput({ input, row }: { input: PromotionRewardReversal; row: StoredPromotionReward }): void {
  if (input.originalQuantity !== row.quantity || !Number.isSafeInteger(input.cumulativeRevokeQuantity)
    || input.cumulativeRevokeQuantity < 0 || input.cumulativeRevokeQuantity > row.quantity || !input.requestKey || !input.evidenceId) {
    throw new Error("promotion_invalid_reversal");
  }
}
