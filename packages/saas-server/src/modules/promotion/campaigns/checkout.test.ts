import { beforeEach, describe, expect, it, vi } from "vitest";
import { checkoutOffer, NOW } from "../discounts/checkout/tests/test-fixtures";
import type { DiscountResource } from "../discounts/resources/contracts";
import { validateCampaignCheckout } from "./checkout";
// Load the local readiness adapter before measuring the bounded validation path.
import "../discounts/checkout/offers";

const mocks = vi.hoisted(() => ({ get: vi.fn(), providerService: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@xsaas/saas-cloudflare/database/index.ts", () => ({ getDB: vi.fn() }));

const records = new Map<string, DiscountResource>();
const database = {
  prepare: vi.fn(() => { throw new Error("unexpected_sql"); }),
  batch: vi.fn(async () => []),
  getBookmark: () => null,
} satisfies D1DatabaseSession;

beforeEach(() => {
  records.clear();
  vi.clearAllMocks();
  mocks.get.mockImplementation(async ({ operationId }: { operationId: string }) => records.get(operationId) ?? null);
});

describe("campaign checkout publication validation", () => {
  it("accepts a real bound Coupon using the supplied session without provider construction", async () => {
    const offer = checkoutOffer();
    seed(offer);
    expect(await validateCampaignCheckout(input(offer))).toBe(true);
    expect(mocks.get).toHaveBeenCalledWith({ operationId: offer.resource.operationId });
    expect(database.prepare).not.toHaveBeenCalled();
    expect(database.batch).not.toHaveBeenCalled();
    expect(mocks.providerService).not.toHaveBeenCalled();
  });

  it("requires the underlying ready Coupon for a PromotionCode", async () => {
    const offer = checkoutOffer({ code: true });
    seed(offer);
    expect(await validateCampaignCheckout(input(offer))).toBe(true);
    records.delete(offer.coupon.operationId);
    expect(await validateCampaignCheckout(input(offer))).toBe(false);
    records.set(offer.coupon.operationId, { ...offer.coupon, desiredState: "disabled" });
    expect(await validateCampaignCheckout(input(offer))).toBe(false);
  });

  it("refuses absent bindings or missing resources without fabricating an identity", async () => {
    const offer = checkoutOffer();
    expect(await validateCampaignCheckout({ ...input(offer), rule: { ...offer.rule, checkoutDiscount: undefined } })).toBe(false);
    expect(mocks.get).not.toHaveBeenCalled();
    expect(await validateCampaignCheckout(input(offer))).toBe(false);
  });

  it("refuses readiness for a different campaign or intended revision", async () => {
    const offer = checkoutOffer();
    seed(offer);
    expect(await validateCampaignCheckout({ ...input(offer), revision: offer.campaign.revision + 1 })).toBe(false);
    expect(await validateCampaignCheckout({ ...input(offer), campaignId: `${offer.campaign.campaignId}-other` })).toBe(false);
  });

  it("refuses unknown, disabled and expired resource snapshots", async () => {
    for (const patch of [{ status: "unknown" as const }, { desiredState: "disabled" as const }]) {
      const offer = checkoutOffer();
      seed(offer);
      records.set(offer.resource.operationId, { ...offer.resource, ...patch });
      expect(await validateCampaignCheckout(input(offer))).toBe(false);
    }
    const offer = checkoutOffer();
    if (offer.resource.specification.terms.kind === "coupon" && offer.resource.providerSnapshot?.terms.kind === "coupon") {
      offer.resource.specification.terms.redeemBy = NOW;
      offer.resource.providerSnapshot.terms.redeemBy = NOW;
    }
    seed(offer);
    expect(await validateCampaignCheckout(input(offer))).toBe(false);
  });

  it("preserves resource read failures instead of treating them as a business refusal", async () => {
    mocks.get.mockRejectedValueOnce(new Error("database_unavailable"));
    await expect(validateCampaignCheckout(input(checkoutOffer()))).rejects.toThrow("database_unavailable");
  });
});

function seed(offer: ReturnType<typeof checkoutOffer>) {
  records.set(offer.resource.operationId, offer.resource);
  records.set(offer.coupon.operationId, offer.coupon);
}

function input(offer: ReturnType<typeof checkoutOffer>) {
  return { campaignId: offer.campaign.campaignId, revision: offer.campaign.revision, rule: offer.rule, now: NOW, readResource: mocks.get };
}
