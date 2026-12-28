/** @aiPurpose Persist campaign drafts and immutable releases with optimistic D1 admission guards. */
import "server-only";
import { createPromotionCampaignSchema, promotionPublishedCampaignTermsSchema, previewPromotionCampaignSchema, publishPromotionCampaignSchema, setPromotionCampaignStateSchema, updatePromotionCampaignSchema, type PromotionCampaignTermsInput } from "@xsaas/saas-server/modules/promotion/schemas/campaign.ts";
import { campaignEditFailure, campaignRewardPlans, campaignRuleIdentityFailure, campaignStateFailure } from "./policy";
import type { CampaignTerms, PromotionCampaignsService, PromotionResult } from "../contracts";

import type { PromotionCampaignsDependencies } from "./ports";

export function createPromotionCampaignsService({ repo, validatePackage, validateCheckout, now: clock }: PromotionCampaignsDependencies): PromotionCampaignsService {
  async function validateTerms(terms: PromotionCampaignTermsInput): Promise<boolean> {
    for (const rule of terms.rules) {
      for (const { reward } of campaignRewardPlans(rule)) {
        if (!await validatePackage({ reward })) {
          return false;
        }
      }
    }
    return true;
  }

  async function checkoutReady({ campaignId, revision, terms, now }: {
    campaignId: string; revision: number; terms: CampaignTerms; now: number;
  }): Promise<boolean> {
    for (const rule of terms.rules) {
      if (rule.kind === "checkout_discount") {
        const input = { campaignId, revision, rule, now };
        const ready = await validateCheckout(input);
        if (!ready) {
          return false;
        }
      }
    }
    return true;
  }

  const service: PromotionCampaignsService = {
    async previewDraft(input) {
      const parsed = previewPromotionCampaignSchema.safeParse(input);
      return parsed.success && await validateTerms(parsed.data.terms)
        ? { ok: true, value: { terms: parsed.data.terms } }
        : invalidInput();
    },

    async createDraft(input) {
      const parsed = createPromotionCampaignSchema.safeParse(input);
      if (!parsed.success || !await validateTerms(parsed.data.terms)) {
        return invalidInput();
      }
      const { terms, now = clock() } = parsed.data;
      const campaign = await repo.createDraft({ terms, now });
      return { ok: true, value: campaign };
    },

    async updateDraft(input) {
      const parsed = updatePromotionCampaignSchema.safeParse(input);
      if (!parsed.success) {
        return invalidInput();
      }
      const { campaignId, expectedVersion, terms, now = clock() } = parsed.data;
      const campaign = await service.get({ campaignId });
      if (!campaign) {
        return { ok: false, error: { code: "not_found" } };
      }
      const failure = campaignEditFailure({ campaign, expectedVersion });
      if (failure) {
        return { ok: false, error: failure };
      }
      if (!await validateTerms(terms)) {
        return invalidInput();
      }
      const updated = await repo.updateDraft({ campaignId, expectedVersion, terms, now });
      return updated ? { ok: true, value: updated } : revisionConflict();
    },

    async publish(input) {
      const parsed = publishPromotionCampaignSchema.safeParse(input);
      if (!parsed.success) {
        return invalidInput();
      }
      const { campaignId, expectedVersion, now = clock() } = parsed.data;
      const campaign = await service.get({ campaignId });
      if (!campaign) {
        return { ok: false, error: { code: "not_found" } };
      }
      const failure = campaignEditFailure({ campaign, expectedVersion });
      if (failure) {
        return { ok: false, error: failure };
      }
      const terms = promotionPublishedCampaignTermsSchema.safeParse(campaign.draft);
      if (!terms.success || !await validateTerms(terms.data)) {
        return invalidInput();
      }
      const revision = (campaign.activeRevision ?? 0) + 1;
      if (!await checkoutReady({ campaignId, revision, terms: terms.data, now })) {
        return notReady();
      }
      const released = await repo.releasedIdentities({ campaignId, keys: terms.data.rules.map((rule) => rule.key) });
      const identityFailure = campaignRuleIdentityFailure({ rules: terms.data.rules, released });
      if (identityFailure) {
        return { ok: false, error: identityFailure };
      }
      const committed = await repo.publish({ campaignId, expectedVersion, revision, terms: terms.data, now });
      return committed ? { ok: true, value: { ...terms.data, campaignId, revision, publishedAt: now } } : revisionConflict();
    },

    async setState(input) {
      const parsed = setPromotionCampaignStateSchema.safeParse(input);
      if (!parsed.success) {
        return invalidInput();
      }
      const { campaignId, state, now = clock() } = parsed.data;
      const campaign = await service.get({ campaignId });
      if (!campaign) {
        return { ok: false, error: { code: "not_found" } };
      }
      const failure = campaignStateFailure({ campaign, state });
      if (failure) {
        return { ok: false, error: failure };
      }
      if (campaign.state === state) {
        return { ok: true, value: campaign };
      }
      if (state === "active") {
        const released = await service.getRevision({ campaignId });
        if (!released) {
          return notReady();
        }
        if (released.revision !== campaign.activeRevision) {
          return revisionConflict();
        }
        if (!await checkoutReady({ campaignId, revision: released.revision, terms: released, now })) {
          return notReady();
        }
      }
      const updated = await repo.setState({ campaignId, expectedVersion: campaign.draftVersion, state, now });
      return updated ? { ok: true, value: updated } : revisionConflict();
    },

    get: repo.get,
    getRevision: repo.getRevision,
    list: repo.list,
    listPublished: repo.listPublished,
  };
  return service;
}

function invalidInput(): PromotionResult<never> {
  return { ok: false, error: { code: "invalid_input" } };
}

function revisionConflict(): PromotionResult<never> {
  return { ok: false, error: { code: "revision_conflict" } };
}

function notReady(): PromotionResult<never> {
  return { ok: false, error: { code: "not_ready" } };
}

