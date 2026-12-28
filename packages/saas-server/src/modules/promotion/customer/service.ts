/** @aiPurpose Bind cookie and account bearer authentication to the native customer promotion services. */
import "server-only";

import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { z } from "@xsaas/saas-server/contracts/validation.ts";
import { mapInBatches } from "@xsaas/saas-server/runtime/utils/async/map-in-batches.ts";
import { promotionCustomerCheckInSchema, promotionCustomerOverviewSchema, promotionCustomerPageSchema, promotionCustomerRedemptionSchema, type PromotionCustomerCheckInInput, type PromotionCustomerOverviewInput, type PromotionCustomerPageInput, type PromotionCustomerRedemptionInput } from "@xsaas/saas-server/modules/promotion/schemas/promotion-customer.ts";
import type { PromotionActor, PromotionPage, PromotionResult } from "../contracts";
import type { CustomerPromotionCheckIn, CustomerPromotionCheckInOffer, CustomerPromotionOverview, CustomerPromotionReceipt, CustomerPromotionReferral, CustomerPromotionReward, PromotionCustomerService } from "./contracts";
import { toCustomerPromotionCheckIn, toCustomerPromotionOnboarding, toCustomerPromotionReceipt, toCustomerPromotionReferral, toCustomerPromotionReward } from "./projections";

import type { PromotionCustomerDependencies } from "./ports";

const OVERVIEW_PAGE_SIZE = 10;
const QUERY_CONCURRENCY = 4;
const EMPTY_OVERVIEW_INPUT: PromotionCustomerOverviewInput = {};


export function createPromotionCustomerService({ access, campaigns, checkIns: checkInsService, codes, onboarding, referrals, rewards }: PromotionCustomerDependencies): PromotionCustomerService {
  return { getOverview: readOverview, listRewards: listMyPromotionRewards, listReferrals: listMyPromotionReferrals,
    getCheckIn: getMyPromotionCheckIn, claimCheckIn: claimMyPromotionCheckIn, redeemCode: redeemMyPromotionCode };

  async function readOverview(input: PromotionCustomerOverviewInput = EMPTY_OVERVIEW_INPUT): Promise<CustomerPromotionOverview> {
    const page = promotionCustomerOverviewSchema.parse(input);
    const actor = await access.readActor();
    const [referral, referralPage, gifts, checkIns, rewards] = await Promise.all([
      referrals.getMySummary({ actor }),
      readCustomerPage(() => referrals.listMyReferrals({ actor, page: { limit: OVERVIEW_PAGE_SIZE, cursor: page.referralCursor } })),
      onboarding.listMyProgress({ actor }),
      readCheckIns({ actor, page: { limit: OVERVIEW_PAGE_SIZE, cursor: page.checkInCursor } }),
      readRewards({ actor, page: { limit: OVERVIEW_PAGE_SIZE, cursor: page.rewardCursor } }),
    ]);
    return {
      referral: referral.ok ? { ok: true, value: {
        code: referral.value.code, codeActive: referral.value.codeActive, registered: referral.value.registered, verified: referral.value.verified,
      } } : { ok: false, error: { code: referral.error.code, ...(referral.error.retryAt === undefined ? {} : { retryAt: referral.error.retryAt }) } },
      referrals: { items: referralPage.items.map(toCustomerPromotionReferral), nextCursor: referralPage.nextCursor },
      onboarding: gifts.map(toCustomerPromotionOnboarding),
      checkIns,
      rewards,
    };
  }

  /** @aiPurpose List only the authenticated personal beneficiary's rewards. @aiUsage No Stripe flag or provider readiness gates this local read. */
  async function listMyPromotionRewards(input: PromotionCustomerPageInput = {}): Promise<PromotionPage<CustomerPromotionReward>> {
    const page = promotionCustomerPageSchema.parse(input);
    return readRewards({ actor: await access.readActor(), page });
  }

  /** @aiPurpose Page masked invite sources without exposing their orders or accounts. @aiUsage A caller cannot supply another referrer. */
  async function listMyPromotionReferrals(input: PromotionCustomerPageInput = {}): Promise<PromotionPage<CustomerPromotionReferral>> {
    const page = promotionCustomerPageSchema.parse(input);
    const actor = await access.readActor();
    const native = await readCustomerPage(() => referrals.listMyReferrals({ actor, page }));
    return { items: native.items.map(toCustomerPromotionReferral), nextCursor: native.nextCursor };
  }

  /** @aiPurpose Obtain native check-in eligibility for this user and rule. @aiUsage Period and clock are never supplied by the caller. */
  async function getMyPromotionCheckIn(input: PromotionCustomerCheckInInput): Promise<PromotionResult<CustomerPromotionCheckIn>> {
    const selection = promotionCustomerCheckInSchema.parse(input);
    const result = await checkInsService.getStatus({ actor: await access.readActor(), ...selection });
    return toCustomerPromotionCheckIn(result);
  }

  /** @aiPurpose Claim through the native idempotent check-in policy. @aiUsage Recheck live auth per mutation; accepted is distinct from delivered. */
  async function claimMyPromotionCheckIn(input: PromotionCustomerCheckInInput): Promise<PromotionResult<CustomerPromotionReceipt>> {
    const selection = promotionCustomerCheckInSchema.parse(input);
    const actor = await access.requireActor();
    return toCustomerPromotionReceipt(await checkInsService.claim({ actor, ...selection }));
  }

  /** @aiPurpose Redeem a code through native cap/budget admission. @aiUsage Retain the same code and requestKey after response loss; there is no public arbitrary reward grant. */
  async function redeemMyPromotionCode(input: PromotionCustomerRedemptionInput): Promise<PromotionResult<CustomerPromotionReceipt>> {
    const command = promotionCustomerRedemptionSchema.parse(input);
    const actor = await access.requireActor();
    return toCustomerPromotionReceipt(await codes.redeem({ actor, ...command }));
  }

  async function readRewards({ actor, page }: { actor: PromotionActor; page: PromotionCustomerPageInput }): Promise<PromotionPage<CustomerPromotionReward>> {
    const native = await readCustomerPage(() => rewards.listMine({ actor, page }));
    return { items: native.items.map(toCustomerPromotionReward), nextCursor: native.nextCursor };
  }

  async function readCheckIns({ actor, page }: { actor: PromotionActor; page: PromotionCustomerPageInput }): Promise<PromotionPage<CustomerPromotionCheckInOffer>> {
    const native = await readCustomerPage(() => campaigns.listPublished({ kind: "check_in", page }));
    const service = checkInsService;
    const offers = native.items.flatMap((revision) => revision.rules
      .filter((rule) => rule.kind === "check_in")
      .map((rule) => ({ name: revision.name, campaignId: revision.campaignId, ruleKey: rule.key })));
    const items = await mapInBatches({
      items: offers,
      batchSize: QUERY_CONCURRENCY,
      fn: async (offer) => ({ ...offer, status: toCustomerPromotionCheckIn(await service.getStatus({ actor, campaignId: offer.campaignId, ruleKey: offer.ruleKey })) }),
    });
    return { items, nextCursor: native.nextCursor };
  }

}

async function readCustomerPage<T>(read: () => Promise<T>): Promise<T> {
  try {
    return await read();
  } catch (error) {
    if (error instanceof SyntaxError || error instanceof z.ZodError
      || (error instanceof Error && error.message === "promotion_invalid_cursor")) {
      throw new ActionError("BAD_REQUEST", { key: "Client.Promotion.Customer.failures.invalid_input" });
    }
    throw error;
  }
}
