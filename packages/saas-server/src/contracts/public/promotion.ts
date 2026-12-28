/** @aiPurpose Declare account-only customer promotion operations for REST and derived MCP clients. */
import { publicOperation } from "@xsaas/saas-server/contracts/public-operation.ts";
import { z } from "@xsaas/saas-server/contracts/validation.ts";
import { promotionCustomerCheckInSchema, promotionCustomerRedemptionSchema } from "@xsaas/saas-server/modules/promotion/schemas/promotion-customer.ts";
import { promotionCheckInResultSchema, promotionCustomerPageQuerySchema, promotionOverviewQuerySchema, promotionOverviewResponseSchema, promotionReceiptResultSchema, promotionReferralPageResponseSchema, promotionRewardPageResponseSchema } from "@xsaas/saas-server/modules/api/schemas/promotion.schema.ts";

/** @aiPurpose Offer only authenticated personal promotion reads and explicit user claims. @aiUsage Register on the public contract root; no staff, arbitrary grant or trusted fact operations. */
export const promotionContract = {
  getMyPromotionOverview: publicOperation({
    serverAction: false,
    sessionAuth: "verified",
    operationId: "getMyPromotionOverview", tags: ["Promotion"], summary: "Read your promotion center",
    description: "Read your own referral code and masked invite statistics, fixed newcomer enrollments with finite progress, check-in eligibility and reward history. Newcomer gifts do not require an invitation. History remains available independently of Stripe checkout. The server derives the account and personal workspace; a team-scoped credential cannot call this operation.",
    scope: "promotion:read", audience: "account", method: "GET", path: "/promotions",
    input: z.object({ query: promotionOverviewQuerySchema }), output: promotionOverviewResponseSchema,
  }),
  listMyPromotionRewards: publicOperation({
    serverAction: false,
    sessionAuth: "verified",
    operationId: "listMyPromotionRewards", tags: ["Promotion"], summary: "List your promotion rewards",
    description: "List only your personal reward promises with exact package revision, quantity, original validity window and current delivery state. Pending admission is distinct from delivered assets. Cursors remain opaque and never select another beneficiary. This read does not grant, retry or reverse rewards.",
    scope: "promotion:read", audience: "account", method: "GET", path: "/promotions/rewards",
    input: z.object({ query: promotionCustomerPageQuerySchema }), output: promotionRewardPageResponseSchema,
  }),
  listMyPromotionReferrals: publicOperation({
    serverAction: false,
    sessionAuth: "verified",
    operationId: "listMyPromotionReferrals", tags: ["Promotion"], summary: "List your masked referral sources",
    description: "Read a bounded page of your own masked referral registrations and verification times. Does not reveal invitee emails, account identifiers, purchases or their rewards.",
    scope: "promotion:read", audience: "account", method: "GET", path: "/promotions/referrals",
    input: z.object({ query: promotionCustomerPageQuerySchema }), output: promotionReferralPageResponseSchema,
  }),
  getMyPromotionCheckIn: publicOperation({
    serverAction: false,
    sessionAuth: "verified",
    operationId: "getMyPromotionCheckIn", tags: ["Promotion"], summary: "Read your check-in eligibility",
    description: "Read current eligibility, last accepted claim and next eligible time for a published check-in rule. Calendar time zone and rolling period are fixed by the native campaign; callers cannot supply a period or clock. Preview reserves nothing and the claim rechecks eligibility.",
    scope: "promotion:read", audience: "account", method: "GET", path: "/promotions/check-ins/{campaignId}/{ruleKey}",
    input: z.object({ params: promotionCustomerCheckInSchema }), output: promotionCheckInResultSchema,
  }),
  claimMyPromotionCheckIn: publicOperation({
    serverAction: "promotions",
    operationId: "claimMyPromotionCheckIn", tags: ["Promotion"], summary: "Claim your current check-in reward",
    description: "Accept one eligible check-in using a server-derived period and stable source identity. Repeat calls in the same period recover the original receipt and cannot add rewards. Inspect ok and error.code; an accepted pending reward does not prove Billing delivery.",
    scope: "promotion:write", audience: "account", method: "POST", path: "/promotions/check-ins",
    sessionAuth: "verified", rateLimit: "SETTINGS", rateLimitKey: "user",
    input: z.object({ body: promotionCustomerCheckInSchema }), output: promotionReceiptResultSchema,
  }),
  redeemMyPromotionCode: publicOperation({
    serverAction: "promotions",
    operationId: "redeemMyPromotionCode", tags: ["Promotion"], summary: "Redeem an entitlement code",
    description: "Redeem a case-sensitive entitlement code into your authenticated personal workspace. Preserve code and requestKey after a lost response to recover the original claim; changed parameters conflict. Code, batch, campaign and per-user limits are checked atomically by the native service. Referral and checkout discount codes are separate purposes. This operation cannot select arbitrary packages, recipients or quantities.",
    scope: "promotion:write", audience: "account", method: "POST", path: "/promotions/redemptions",
    sessionAuth: "verified", rateLimit: "SETTINGS", rateLimitKey: "user",
    input: z.object({ body: promotionCustomerRedemptionSchema }), output: promotionReceiptResultSchema,
  }),
};
