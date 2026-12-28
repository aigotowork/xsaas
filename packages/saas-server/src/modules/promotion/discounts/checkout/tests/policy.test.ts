import { expect, test } from "vitest";
import { CHECKOUT_SESSION_MIN_SECONDS, selectCheckoutDiscount, stripeCheckoutDiscount, validateCheckoutCampaignResource } from "../policy";
import { checkoutContext, checkoutOffer, checkoutResourceLimitOffers, NOW } from "./test-fixtures";

test("annual base price is already annual; one discount applies to the exact quantity", () => {
  const result = selectCheckoutDiscount({ context: checkoutContext(), offers: [checkoutOffer()], now: NOW });
  expect(result).toMatchObject({ ok: true, snapshot: { interval: "year", baseAmountMinor: 18000, expectedDiscountMinor: 4500, expectedTotalMinor: 13500 } });
  if (result.ok) {
    expect(stripeCheckoutDiscount(result.snapshot)).toEqual({ coupon: "coupon_remote" });
  }
});

test("typed code wins over automatic and always sends promotion_code", () => {
  const context = { ...checkoutContext(), selection: { code: " save " } };
  const result = selectCheckoutDiscount({ context, offers: [checkoutOffer(), checkoutOffer({ code: true })], now: NOW });
  expect(result.ok).toBe(true);
  if (result.ok) {
    expect(stripeCheckoutDiscount(result.snapshot)).toEqual({ promotion_code: "promo_remote" });
  }
  expect(selectCheckoutDiscount({ context: { ...context, selection: { code: "wrong" } }, offers: [checkoutOffer()], now: NOW }))
    .toEqual({ ok: false, code: "not_found" });
});

test("code restrictions cannot fall back to its less-restricted coupon", () => {
  const offer = checkoutOffer({ code: true });
  const context = { ...checkoutContext(), selection: { code: "SAVE" }, customerId: undefined };
  expect(selectCheckoutDiscount({ context, offers: [offer], now: NOW })).toEqual({ ok: false, code: "not_eligible" });
  expect(selectCheckoutDiscount({ context: { ...context, customerId: "cus_buyer", price: { ...context.price, currency: "eur" } }, offers: [offer], now: NOW }))
    .toEqual({ ok: false, code: "not_eligible" });
});

test("exact product revision, provider product and verified buyer conditions are enforced", () => {
  const offer = checkoutOffer();
  for (const context of [
    { ...checkoutContext(), productRef: { ...checkoutContext().productRef, revision: 2 } },
    { ...checkoutContext(), productId: "other_product" },
    { ...checkoutContext(), actor: { ...checkoutContext().actor!, verified: false } },
    { ...checkoutContext(), target: { workspaceId: "shared-workspace" } },
  ]) {
    expect(selectCheckoutDiscount({ context: { ...context, selection: { campaignId: "campaign" } }, offers: [offer], now: NOW }))
      .toEqual({ ok: false, code: "not_eligible" });
  }
});

test("campaign expiry stops new admission while session grace is a separate fixed window", () => {
  const offer = checkoutOffer();
  const context = { ...checkoutContext(), selection: { campaignId: "campaign" } };
  expect(selectCheckoutDiscount({ context, offers: [offer], now: offer.campaign.endsAt })).toEqual({ ok: false, code: "not_active" });
  const result = selectCheckoutDiscount({ context, offers: [offer], now: NOW });
  expect(result).toMatchObject({ ok: true, snapshot: { admittedAt: NOW, createBefore: NOW + 3600_000 } });
  offer.rule.checkoutDiscount!.sessionGraceSeconds = CHECKOUT_SESSION_MIN_SECONDS - 1;
  expect(selectCheckoutDiscount({ context, offers: [offer], now: NOW })).toEqual({ ok: false, code: "not_ready" });
});

test("foreign provider scope, stale rules and unavailable resources fail closed", () => {
  for (const mutate of [
    (offer: ReturnType<typeof checkoutOffer>) => { offer.resource.accountId = "other_account"; },
    (offer: ReturnType<typeof checkoutOffer>) => { offer.resource.status = "unknown"; },
    (offer: ReturnType<typeof checkoutOffer>) => { offer.resource.revisionId = "old-revision"; },
  ]) {
    const offer = checkoutOffer();
    mutate(offer);
    expect(selectCheckoutDiscount({ context: checkoutContext(), offers: [offer], now: NOW })).toEqual({ ok: false, code: "not_ready" });
  }
});

test("automatic inapplicable offers preserve regular checkout; ambiguous applicable offers refuse", () => {
  expect(selectCheckoutDiscount({ context: checkoutContext(), offers: [checkoutOffer()], now: NOW + 1000 })).toEqual({ ok: true, snapshot: null });
  expect(selectCheckoutDiscount({ context: checkoutContext(), offers: [checkoutOffer(), checkoutOffer()], now: NOW })).toEqual({ ok: false, code: "ambiguous" });
});

test("fixed amount uses exact currency and clamps at zero without claiming cash", () => {
  const offer = checkoutOffer();
  if (offer.coupon.specification.terms.kind === "coupon" && offer.coupon.providerSnapshot!.terms.kind === "coupon") {
    offer.coupon.specification.terms.discount = { kind: "amount", amountMinor: 50_000, currency: "usd" };
    offer.coupon.providerSnapshot!.terms.discount = offer.coupon.specification.terms.discount;
  }
  expect(selectCheckoutDiscount({ context: checkoutContext(), offers: [offer], now: NOW })).toMatchObject({ ok: true, snapshot: { expectedTotalMinor: 0, expectedDiscountMinor: 18000 } });
});

test("preview respects fixed campaign/user limits across revisions and rejects unsafe arithmetic", () => {
  const context = { ...checkoutContext(), selection: { campaignId: "campaign" } };
  expect(selectCheckoutDiscount({ context, offers: [checkoutOffer()], usage: { campaign: { campaignClaims: 1, userClaims: 3, userPeriodClaims: 3, budgetUnits: 0 } }, now: NOW }))
    .toEqual({ ok: false, code: "limit_reached" });
  for (const quantity of [NaN, Infinity, 0, -1, 1.1, Number.MAX_SAFE_INTEGER]) {
    expect(selectCheckoutDiscount({ context: { ...context, quantity }, offers: [checkoutOffer()], now: NOW })).toEqual({ ok: false, code: "invalid_input" });
  }
});

test("publication checks the exact locally recorded binding without buyer or provider calls", () => {
  const offer = checkoutOffer({ code: true });
  const input = { campaignId: offer.campaign.campaignId, revision: offer.campaign.revision,
    rule: offer.rule, resource: offer.resource, coupon: offer.coupon, now: NOW };
  expect(validateCheckoutCampaignResource(input)).toBe(true);
  expect(validateCheckoutCampaignResource({ ...input, revision: 2 })).toBe(false);
  expect(validateCheckoutCampaignResource({ ...input, coupon: null })).toBe(false);
  offer.coupon.desiredState = "disabled";
  expect(validateCheckoutCampaignResource(input)).toBe(false);
});


test.each([
  { amountMinor: 499, quantity: 1, basisPoints: 1250, discountMinor: 62 },
  { amountMinor: 500, quantity: 1, basisPoints: 1250, discountMinor: 63 },
  { amountMinor: 501, quantity: 1, basisPoints: 1250, discountMinor: 63 },
  { amountMinor: 3, quantity: 1, basisPoints: 1250, discountMinor: 0 },
  { amountMinor: 4, quantity: 1, basisPoints: 1250, discountMinor: 1 },
  { amountMinor: 5, quantity: 1, basisPoints: 1250, discountMinor: 1 },
  { amountMinor: 0, quantity: 1, basisPoints: 1250, discountMinor: 0 },
  { amountMinor: 500, quantity: 1, basisPoints: 10000, discountMinor: 500 },
  { amountMinor: 500, quantity: 2, basisPoints: 1250, discountMinor: 125 },
  { amountMinor: 4, quantity: 3, basisPoints: 1250, discountMinor: 2 },
  { amountMinor: 5000, quantity: 1, basisPoints: 1, discountMinor: 1 },
  { amountMinor: Number.MAX_SAFE_INTEGER, quantity: 1, basisPoints: 1250, discountMinor: 1125899906842624 },
])("Stripe subtotal quote $amountMinor × $quantity at $basisPoints basis points discounts $discountMinor", ({ amountMinor, quantity, basisPoints, discountMinor }) => {
  const context = { ...checkoutContext(), price: { amountMinor, currency: "usd" }, quantity };
  const offer = checkoutOffer({ discount: { kind: "percent", basisPoints } });
  const baseAmountMinor = amountMinor * quantity;
  expect(selectCheckoutDiscount({ context, offers: [offer], now: NOW })).toMatchObject({ ok: true, snapshot: {
    baseAmountMinor, expectedDiscountMinor: discountMinor, expectedTotalMinor: baseAmountMinor - discountMinor,
  } });
});

test.each(["month", "year"] as const)("%s price uses one original period subtotal before rounding", (interval) => {
  const context = { ...checkoutContext(), price: { amountMinor: 500, currency: "usd", interval }, quantity: 3 };
  const offer = checkoutOffer({ discount: { kind: "percent", basisPoints: 1250 } });
  expect(selectCheckoutDiscount({ context, offers: [offer], now: NOW })).toMatchObject({ ok: true, snapshot: {
    interval, quantity: 3, baseAmountMinor: 1500, expectedDiscountMinor: 188, expectedTotalMinor: 1312,
  } });
});

test.each([{ amountMinor: 5, expected: 5 }, { amountMinor: 13, expected: 12 }])("fixed $amountMinor minor discount applies once to the quantity subtotal", ({ amountMinor, expected }) => {
  const context = { ...checkoutContext(), price: { amountMinor: 4, currency: "usd" }, quantity: 3 };
  const offer = checkoutOffer({ discount: { kind: "amount", amountMinor, currency: "usd" } });
  expect(selectCheckoutDiscount({ context, offers: [offer], now: NOW })).toMatchObject({ ok: true, snapshot: {
    baseAmountMinor: 12, expectedDiscountMinor: expected, expectedTotalMinor: 12 - expected,
  } });
});

test("fixed discount currency remains exact and invalid original money never reaches rounding", () => {
  const context = { ...checkoutContext(), selection: { campaignId: "campaign" } };
  const offer = checkoutOffer({ discount: { kind: "amount", amountMinor: 5, currency: "eur" } });
  expect(selectCheckoutDiscount({ context, offers: [offer], now: NOW })).toEqual({ ok: false, code: "not_eligible" });
  for (const amountMinor of [-1, 0.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    expect(selectCheckoutDiscount({ context: { ...context, price: { ...context.price, amountMinor } },
      offers: [checkoutOffer()], now: NOW })).toEqual({ ok: false, code: "invalid_input" });
  }
  expect(selectCheckoutDiscount({ context: { ...context, price: { amountMinor: Number.MAX_SAFE_INTEGER, currency: "usd" }, quantity: 2 },
    offers: [checkoutOffer()], now: NOW })).toEqual({ ok: false, code: "invalid_input" });
});

test("P4 child cap1 and parent cap2 use distinct counters and never fall back from an explicit exhausted code", () => {
  const offers = checkoutResourceLimitOffers();
  const [a, b, c] = offers;
  const automatic = checkoutOffer();
  function select(code: string) {
    return selectCheckoutDiscount({ context: { ...checkoutContext(), selection: { code } }, offers: [...offers, automatic], now: NOW });
  }
  expect(select("LIMIT-A")).toMatchObject({ ok: true, snapshot: {
    resourceId: a.resource.operationId, couponId: a.coupon.providerObjectId, promotionCodeId: a.resource.providerObjectId,
  } });
  a.resource.providerSnapshot!.timesRedeemed = 1;
  a.coupon.providerSnapshot!.timesRedeemed = 1;
  expect(select("LIMIT-A")).toEqual({ ok: false, code: "not_eligible" });
  const second = select("LIMIT-B");
  expect(second).toMatchObject({ ok: true, snapshot: { resourceId: b.resource.operationId, promotionCodeId: b.resource.providerObjectId } });
  if (second.ok) {
    expect(stripeCheckoutDiscount(second.snapshot)).toEqual({ promotion_code: b.resource.providerObjectId });
  }
  b.resource.providerSnapshot!.timesRedeemed = 1;
  a.coupon.providerSnapshot!.timesRedeemed = 2;
  expect(c.resource.providerSnapshot!.timesRedeemed).toBe(0);
  expect(select("LIMIT-C")).toEqual({ ok: false, code: "not_eligible" });
  expect(validateCheckoutCampaignResource({ campaignId: c.campaign.campaignId, revision: 1, rule: c.rule,
    resource: c.resource, coupon: c.coupon, now: NOW })).toBe(false);
});

test.each([-1, 0, 1])("P4 child expiry at deadline plus %s ms is independent of parent headroom and Session grace", (offset) => {
  const deadline = NOW + 10_000;
  const [offer] = checkoutResourceLimitOffers({ expiresAt: deadline, redeemBy: NOW + 30_000 });
  const now = deadline + offset;
  const result = selectCheckoutDiscount({ context: { ...checkoutContext(), selection: { code: "LIMIT-A" } }, offers: [offer, checkoutOffer()], now });
  expect(offer.coupon.providerSnapshot).toMatchObject({ active: true, timesRedeemed: 0, terms: { maxRedemptions: 2, redeemBy: NOW + 30_000 } });
  expect(offer.resource.providerSnapshot).toMatchObject({ active: true, timesRedeemed: 0, terms: { maxRedemptions: 1, expiresAt: deadline } });
  if (offset < 0) {
    expect(result).toMatchObject({ ok: true, snapshot: { admittedAt: now, createBefore: NOW + 3_610_000 } });
  } else {
    expect(result).toEqual({ ok: false, code: "not_eligible" });
  }
});

test.each([-1, 0, 1])("P4 direct Coupon expiry at deadline plus %s ms uses its own deadline", (offset) => {
  const offer = checkoutOffer();
  if (offer.coupon.specification.terms.kind !== "coupon") {
    throw new Error("coupon_terms_required");
  }
  offer.coupon.specification.terms.redeemBy = NOW + 10_000;
  offer.campaign.endsAt = NOW + 30_000;
  const result = selectCheckoutDiscount({ context: { ...checkoutContext(), selection: { campaignId: offer.campaign.campaignId } },
    offers: [offer], now: NOW + 10_000 + offset });
  expect(result.ok).toBe(offset < 0);
  if (offset >= 0) {
    expect(result).toEqual({ ok: false, code: "not_eligible" });
  }
});

test.each([
  "local_account", "local_mode", "remote_account", "remote_mode", "provider_object", "operation_owner", "revision_owner",
  "remote_parent", "local_parent", "parent_provider_object", "parent_operation_owner", "child_cap_rule", "child_expiry_rule",
] as const)("P4 exact resource identity refuses $0 drift before admission", (drift) => {
  const [offer] = checkoutResourceLimitOffers();
  const code = offer.resource;
  const snapshot = code.providerSnapshot!;
  switch (drift) {
    case "local_account": code.accountId = "acct_foreign"; break;
    case "local_mode": code.mode = "live"; break;
    case "remote_account": snapshot.scope = { ...snapshot.scope, accountId: "acct_foreign" }; break;
    case "remote_mode": snapshot.scope = { ...snapshot.scope, mode: "live" }; break;
    case "provider_object": snapshot.objectId = "promo_foreign"; break;
    case "operation_owner": snapshot.operationId = "foreign-operation"; break;
    case "revision_owner": snapshot.revisionId = "foreign-revision"; break;
    case "remote_parent":
      if (snapshot.terms.kind === "promotion_code") {
        snapshot.terms.couponId = "coupon_foreign";
      }
      break;
    case "local_parent":
      if (code.specification.terms.kind === "promotion_code") {
        code.specification.terms.couponResourceId = "foreign-parent-operation";
      }
      break;
    case "parent_provider_object": offer.coupon.providerSnapshot!.objectId = "coupon_foreign"; break;
    case "parent_operation_owner": offer.coupon.providerSnapshot!.operationId = "foreign-parent-operation"; break;
    case "child_cap_rule": snapshot.terms.maxRedemptions = 2; break;
    case "child_expiry_rule":
      if (snapshot.terms.kind === "promotion_code") {
        snapshot.terms.expiresAt = NOW + 1000;
      }
      break;
  }
  expect(selectCheckoutDiscount({ context: { ...checkoutContext(), selection: { code: "LIMIT-A" } },
    offers: [offer, checkoutOffer()], now: NOW })).toEqual({ ok: false, code: "not_ready" });
});
