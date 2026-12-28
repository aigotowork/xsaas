/** @aiPurpose Exercise the native server checkout admission service through injected store, offers and clock. */
import { expect, test, vi } from "vitest";
import { createCheckoutDiscountService } from "../service";
import { type CheckoutAdmissionRepo } from "@xsaas/saas-server/modules/promotion/repository/index.ts";
import type { CheckoutDiscountAdmission } from "../contracts";
import { checkoutContext, checkoutOffer, checkoutResourceLimitOffers, NOW } from "./test-fixtures";

// The Node runner needs the marker boundary for this explicitly server-only service.
vi.mock("server-only", () => ({}));

test("preview and admission use the same selector and persist the exact quote before provider work", async () => {
  const f = fixture();
  const preview = await f.service.preview(f.command.context);
  const admitted = await f.service.admit(f.command);
  expect(preview).toEqual({ ok: true, snapshot: admitted.snapshot });
  expect(admitted.checkoutContext).toEqual(f.command.context);
  expect(admitted.providerObjectId).toBeNull();
});

test("same receipt survives disabled/new activity and lost provider linkage without a new offer read", async () => {
  const f = fixture();
  const admitted = await f.service.admit(f.command);
  f.loadOffers.mockRejectedValue(new Error("provider unavailable or activity disabled"));
  expect(await f.service.admit(f.command)).toEqual(admitted);
  await f.service.linkProvider({ admissionId: admitted.admissionId, providerObjectId: "cs_original" });
  expect(await f.service.admit(f.command)).toMatchObject({ admissionId: admitted.admissionId, providerObjectId: "cs_original" });
  expect(f.loadOffers).toHaveBeenCalledOnce();
  await expect(f.service.linkProvider({ admissionId: admitted.admissionId, providerObjectId: "cs_other" })).rejects.toMatchObject({ code: "billing_provider_object_mismatch" });
});

test("reusing a request key with another code, actor, price or quantity conflicts", async () => {
  const f = fixture();
  await f.service.admit(f.command);
  await expect(f.service.admit({ ...f.command, requestPayload: "changed-parameters" })).rejects.toMatchObject({ code: "billing_request_conflict" });
});

test("a no-discount admission stays no-discount when a campaign is later enabled", async () => {
  const f = fixture();
  f.loadOffers.mockResolvedValueOnce([]);
  const admitted = await f.service.admit(f.command);
  expect(admitted.snapshot).toBeNull();
  expect(admitted.checkoutContext?.priceId).toBe(f.command.context.priceId);
  expect((await f.service.admit(f.command)).snapshot).toBeNull();
  expect(f.loadOffers).toHaveBeenCalledOnce();
});

test("concurrent last-place requests serialize at the conditional store, while same-key retries converge", async () => {
  const f = fixture();
  const offer = checkoutOffer();
  offer.campaign.limits.campaignClaims = 1;
  f.loadOffers.mockResolvedValue([offer]);
  const results = await Promise.allSettled([f.service.admit(f.command), f.service.admit({ ...f.command, requestKey: "second-key" })]);
  expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
  expect(results.filter((result) => result.status === "rejected")).toHaveLength(1);
  const [first, second] = await Promise.all([f.service.admit(f.command), f.service.admit(f.command)]);
  expect(first.admissionId).toBe(second.admissionId);
  expect(f.rows).toHaveLength(1);
});

test("half-minor preview/admission keeps its original quote after disable and provider-link retry", async () => {
  const context = { ...checkoutContext(), price: { amountMinor: 500, currency: "usd" }, quantity: 1 };
  const f = fixture({ context, offer: checkoutOffer({ discount: { kind: "percent", basisPoints: 1250 } }) });
  const preview = await f.service.preview(context);
  const admitted = await f.service.admit(f.command);
  expect(preview).toEqual({ ok: true, snapshot: admitted.snapshot });
  expect(admitted.snapshot).toMatchObject({ baseAmountMinor: 500, expectedDiscountMinor: 63, expectedTotalMinor: 437 });
  f.loadOffers.mockRejectedValue(new Error("original promotion is disabled"));
  await f.service.linkProvider({ admissionId: admitted.admissionId, providerObjectId: "cs_original" });
  expect(await f.service.admit(f.command)).toMatchObject({ snapshot: admitted.snapshot, providerObjectId: "cs_original" });
  expect(f.loadOffers).toHaveBeenCalledTimes(2);
  expect(f.rows).toHaveLength(1);
});

test("a historical admitted quote is replayed unchanged after pricing rules change", async () => {
  const context = { ...checkoutContext(), price: { amountMinor: 500, currency: "usd" }, quantity: 1 };
  const f = fixture({ context, offer: checkoutOffer({ discount: { kind: "percent", basisPoints: 1250 } }) });
  const admitted = await f.service.admit(f.command);
  if (!admitted.snapshot) {
    throw new Error("test_original_discount_snapshot_required");
  }
  admitted.snapshot = { ...admitted.snapshot, baseAmountMinor: 500, expectedDiscountMinor: 62, expectedTotalMinor: 438 };
  f.loadOffers.mockRejectedValue(new Error("current activity is unavailable"));
  const replayed = await f.service.admit(f.command);
  expect(replayed.snapshot).toMatchObject({ baseAmountMinor: 500, expectedDiscountMinor: 62, expectedTotalMinor: 438 });
  expect(f.loadOffers).toHaveBeenCalledOnce();
});

test("P4 separate child/parent cap refusals preserve original linked receipts for distinct buyers", async () => {
  const offers = checkoutResourceLimitOffers();
  const f = fixture({ offers });
  function commandFor({ suffix, buyer }: { suffix: string; buyer: string }) {
    const context = { ...checkoutContext(), actorId: buyer, customerId: `cus_${buyer}`, target: { workspaceId: `space_${buyer}` },
      actor: { userId: buyer, verified: true, suspended: false, personalWorkspaceId: `space_${buyer}` }, selection: { code: `LIMIT-${suffix}` } };
    return { context, requestKey: `original-${buyer}`, requestPayload: JSON.stringify(context) };
  }
  const commandA = commandFor({ suffix: "A", buyer: "buyer-a" });
  const a = await f.service.admit(commandA);
  await f.service.linkProvider({ admissionId: a.admissionId, providerObjectId: "cs_original_a" });
  offers[0].resource.providerSnapshot!.timesRedeemed = 1;
  offers[0].coupon.providerSnapshot!.timesRedeemed = 1;
  await expect(f.service.admit(commandFor({ suffix: "A", buyer: "buyer-a-denied" }))).rejects.toMatchObject({
    code: "billing_product_not_for_sale", message: "discount_not_eligible",
  });
  expect(f.rows).toHaveLength(1);
  const commandB = commandFor({ suffix: "B", buyer: "buyer-b" });
  const b = await f.service.admit(commandB);
  await f.service.linkProvider({ admissionId: b.admissionId, providerObjectId: "cs_original_b" });
  offers[1].resource.providerSnapshot!.timesRedeemed = 1;
  offers[0].coupon.providerSnapshot!.timesRedeemed = 2;
  await expect(f.service.admit(commandFor({ suffix: "C", buyer: "buyer-c-denied" }))).rejects.toMatchObject({
    code: "billing_product_not_for_sale", message: "discount_not_eligible",
  });
  expect(f.rows).toHaveLength(2);
  const reads = f.loadOffers.mock.calls.length;
  f.loadOffers.mockRejectedValue(new Error("fresh resource admission unavailable"));
  for (const command of [commandA, commandB]) {
    const original = command === commandA ? a : b;
    expect(await f.service.admit(command)).toEqual(original);
    await expect(f.service.admit({ ...command, requestPayload: "different-original-parameters" })).rejects.toMatchObject({ code: "billing_request_conflict" });
  }
  expect(f.loadOffers).toHaveBeenCalledTimes(reads);
  expect(f.rows).toHaveLength(2);
  expect(f.rows.map((row) => row.providerObjectId)).toEqual(["cs_original_a", "cs_original_b"]);
  expect(f.rows.map((row) => row.snapshot?.promotionCodeId)).toEqual(offers.slice(0, 2).map((offer) => offer.resource.providerObjectId));
});

test.each([0, 1])("P4 child expiry plus %s ms refuses a fresh request while the original linked receipt replays", async (offset) => {
  const deadline = NOW + 10_000;
  const offers = checkoutResourceLimitOffers({ expiresAt: deadline, redeemBy: NOW + 30_000 });
  const context = { ...checkoutContext(), selection: { code: "LIMIT-A" } };
  const f = fixture({ offers, context });
  f.clock.now = deadline - 1;
  const admitted = await f.service.admit(f.command);
  await f.service.linkProvider({ admissionId: admitted.admissionId, providerObjectId: "cs_before_expiry" });
  const original = structuredClone(admitted);
  f.clock.now = deadline + offset;
  await expect(f.service.admit({ ...f.command, requestKey: "fresh-after-expiry" })).rejects.toMatchObject({ code: "billing_product_not_for_sale" });
  expect(f.rows).toHaveLength(1);
  const reads = f.loadOffers.mock.calls.length;
  f.loadOffers.mockRejectedValue(new Error("expired provider resource is unavailable"));
  expect(await f.service.admit(f.command)).toEqual(original);
  expect(f.loadOffers).toHaveBeenCalledTimes(reads);
  expect(admitted.snapshot).toMatchObject({ admittedAt: deadline - 1, createBefore: NOW + 3_610_000,
    resourceId: offers[0].resource.operationId, promotionCodeId: offers[0].resource.providerObjectId, couponId: offers[0].coupon.providerObjectId });
  await expect(f.service.linkProvider({ admissionId: admitted.admissionId, providerObjectId: "cs_replacement" })).rejects.toMatchObject({ code: "billing_provider_object_mismatch" });
});

function fixture({ context = checkoutContext(), offer = checkoutOffer(), offers = [offer] }: {
  context?: ReturnType<typeof checkoutContext>; offer?: ReturnType<typeof checkoutOffer>; offers?: ReturnType<typeof checkoutOffer>[];
} = {}) {
  const rows: CheckoutDiscountAdmission[] = [];
  const clock = { now: NOW };
  const loadOffers = vi.fn(async () => offers);
  const store: CheckoutAdmissionRepo = {
    async get({ scopeKey, requestKey }) {
      return rows.find((row) => row.scopeKey === scopeKey && row.requestKey === requestKey) ?? null;
    },
    async usage({ campaignIds, actorId }) {
      return Object.fromEntries(campaignIds.map((id) => [id, { campaignClaims: rows.filter((row) => row.snapshot?.campaignId === id).length,
        budgetUnits: 0, userPeriodClaims: rows.filter((row) => row.snapshot?.campaignId === id && row.snapshot.actorId === actorId).length,
        userClaims: rows.filter((row) => row.snapshot?.campaignId === id && row.snapshot.actorId === actorId).length }]));
    },
    async insert({ admission }) {
      const existing = rows.find((row) => row.scopeKey === admission.scopeKey && row.requestKey === admission.requestKey);
      if (existing) {
        return existing;
      }
      if (admission.snapshot && rows.filter((row) => row.snapshot?.campaignId === admission.snapshot!.campaignId).length >= admission.snapshot.campaignClaimLimit) {
        return null;
      }
      const row = { ...admission, admissionId: `admission-${rows.length}` };
      rows.push(row);
      return row;
    },
    async link({ admissionId, providerObjectId }) {
      const row = rows.find((item) => item.admissionId === admissionId);
      if (!row || (row.providerObjectId !== null && row.providerObjectId !== providerObjectId)) {
        return false;
      }
      row.providerObjectId = providerObjectId;
      return true;
    },
  };
  return { rows, loadOffers, clock, service: createCheckoutDiscountService({ repo: store, loadOffers, now: () => clock.now }),
    command: { context, requestKey: "checkout-key", requestPayload: "fixed-parameters" } };
}
