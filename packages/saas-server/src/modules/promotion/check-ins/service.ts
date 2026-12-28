/** @aiPurpose Compose calendar and rolling check-ins through core admission and durable receipts. */
import "server-only";

import { hashToken } from "@xsaas/saas-server/runtime/utils/random-token.ts";

import type { PromotionCampaignsService, PromotionClaimInput, PromotionClaimReceipt, PromotionClaimsService, PromotionResult } from "../contracts";
import type { CheckInInput, CheckInStatus, PromotionCheckInsService } from "./contracts";
import { selectCheckInPeriod, type CheckInPeriod } from "./period";

/** @aiPurpose Create the check-in service used by customer and machine adapters. @aiUsage Inject core services and a trusted actor; core rechecks admission atomically, and rewards recover from the original claim. */
export function createPromotionCheckInsService({ campaigns, claims, now: clock }: {
  campaigns: Pick<PromotionCampaignsService, "getRevision">;
  claims: Pick<PromotionClaimsService, "preview" | "claim" | "getLatestForRule">;
  now: () => number;
}): PromotionCheckInsService {
  return {
    async getStatus(input) {
      const loaded = await load(input);
      if (!loaded.ok) {
        return loaded;
      }
      const { command, period, latest } = loaded.value;
      const preview = await claims.preview(command);
      const coreFailure = preview.ok ? preview.value.failure : preview.error;
      const failure = coreFailure ?? (!period.eligible ? { code: "already_claimed" as const, retryAt: period.nextEligibleAt ?? undefined } : undefined);
      return {
        ok: true,
        value: {
          campaignId: input.campaignId, ruleKey: input.ruleKey, periodKey: period.periodKey,
          eligible: period.eligible && preview.ok && preview.value.eligible,
          nextEligibleAt: period.nextEligibleAt ?? failure?.retryAt ?? null,
          lastClaimAt: latest?.claim.createdAt ?? null,
          currentClaim: period.currentClaimId === latest?.claim.claimId ? latest : null,
          ...(failure ? { failure } : {}),
        } satisfies CheckInStatus,
      };
    },
    async claim(input) {
      const loaded = await load(input);
      if (!loaded.ok) {
        return loaded;
      }
      return claims.claim(loaded.value.command);
    },
  };

  async function load(input: CheckInInput): Promise<PromotionResult<CheckInContext>> {
    const now = input.now ?? clock();
    const [revision, latest] = await Promise.all([
      campaigns.getRevision({ campaignId: input.campaignId }),
      claims.getLatestForRule({ actor: input.actor, campaignId: input.campaignId, ruleKey: input.ruleKey }),
    ]);
    if (!revision) {
      return { ok: false, error: { code: "not_found" } };
    }
    const rule = revision.rules.find((candidate) => candidate.key === input.ruleKey && candidate.kind === "check_in");
    if (!rule?.checkIn) {
      return { ok: false, error: { code: "not_found" } };
    }
    const selected = selectCheckInPeriod({ checkIn: rule.checkIn, now, latestClaim: latest?.claim ?? null });
    if (!selected.ok) {
      return selected;
    }
    const period = selected.value;
    const current = latest && latest.claim.claimId === period.currentClaimId ? latest.claim : null;
    const sourceId = current?.source.sourceId ?? `check-in:${await hashToken(JSON.stringify([input.campaignId, input.ruleKey, input.actor.userId, period.periodKey]))}`;
    return {
      ok: true,
      value: {
        period, latest,
        command: {
          actor: input.actor,
          target: current?.target ?? { userId: input.actor.userId, workspaceId: input.actor.personalWorkspaceId },
          campaignId: input.campaignId, ruleKey: input.ruleKey, periodKey: period.periodKey,
          source: current?.source ?? { kind: "check_in", sourceId },
          requestKey: current?.requestKey ?? sourceId, now,
          ...(rule.checkIn.kind === "rolling" ? { previousClaimId: period.previousClaimId ?? null } : {}),
        },
      },
    };
  }
}

interface CheckInContext {
  command: PromotionClaimInput;
  period: CheckInPeriod;
  latest: PromotionClaimReceipt | null;
}
