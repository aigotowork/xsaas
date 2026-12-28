import { describe, expect, it } from "vitest";

import { TEAM_PLANS, getPlanAmount } from "@xsaas/app/config/constants/plans.ts";
import { TEAM_ADDONS, getAddonAmount, getAddonMaxQuantity } from "@xsaas/app/config/constants/addons.ts";
import { getCatalogRegistry } from "../index";
import { createCatalogRegistry } from "../registry";
import { combineEntitlements, combineGrantedEntitlements, normalizePackageEntitlements, resolveCreditGrants, resolveLegacyPackages, resolvePackages, resolveProduct } from "../resolve";
import { fixture, ref } from "./fixtures";

describe("package combination", () => {
  it("unions features, maximizes bases, adds increments, and keeps quota periods distinct", () => {
    const registry = createCatalogRegistry(fixture());
    const effects = [
      ...resolvePackages({ registry, packages: [ref("base-pack"), ref("larger-pack")] }),
      ...resolvePackages({ registry, packages: [ref("addon-pack")], quantity: 3 }),
    ];
    expect(combineEntitlements({ registry, effects })).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: "export.access", kind: "feature", enabled: true }),
      expect.objectContaining({ id: "storage.capacity", kind: "capacity", amount: 260, unit: "byte" }),
      expect.objectContaining({ id: "messages.monthly", kind: "period_quota", amount: 130, period: { interval: "month", anchor: "calendar_utc" } }),
      expect.objectContaining({ id: "messages.daily", kind: "period_quota", amount: 15, period: { interval: "day", anchor: "calendar_utc" } }),
    ]));
    const credits = resolveCreditGrants({ registry, effects });
    expect(credits).toEqual([
      expect.objectContaining({ wallet: ref("tokens"), amount: 100, package: ref("base-pack"), effectId: "monthly-tokens", expiry: { kind: "grant_period_end" } }),
      expect.objectContaining({ wallet: ref("tokens"), amount: 75, package: ref("addon-pack"), effectId: "purchased-tokens", expiry: { kind: "never" } }),
    ]);
    expect(combineGrantedEntitlements({ registry, effects: normalizePackageEntitlements({ registry, effects }) })).toEqual(combineEntitlements({ registry, effects }));
  });

  it("rejects unsafe quantities, duplicate recipe selection and overflowing combined amounts", () => {
    const registry = createCatalogRegistry(fixture());
    expect(() => resolvePackages({ registry, packages: [ref("base-pack")], quantity: 0.5 })).toThrow("catalog_integer_out_of_bounds");
    expect(() => resolvePackages({ registry, packages: [ref("base-pack"), ref("base-pack")] })).toThrow("catalog_duplicate_package_selection");
    const effects = resolvePackages({ registry, packages: [ref("addon-pack")], quantity: 1_000 });
    expect(() => combineEntitlements({ registry, effects })).toThrow("catalog_amount_exceeds_unit");
    const creditEffects = resolvePackages({ registry, packages: [ref("addon-pack")], quantity: 1_000_000 });
    expect(() => resolveCreditGrants({ registry, effects: creditEffects })).toThrow("catalog_amount_exceeds_unit");
  });

  it("reselects canonical published effect content for preview and execution", () => {
    const registry = createCatalogRegistry(fixture());
    const effects = resolvePackages({ registry, packages: [ref("larger-pack")] });
    effects[0] = { ...effects[0], effect: { ...effects[0].effect, kind: "capacity", entitlement: ref("storage.capacity"), mode: "add", amount: 9_999, validity: "grant_window" } };
    expect(combineEntitlements({ registry, effects })[0]).toMatchObject({ amount: 200 });
    effects[0].effect.id = "missing";
    expect(() => combineEntitlements({ registry, effects })).toThrow("catalog_unknown_effect");
  });

  it("uses integer product quantities and returns the same package recipe", () => {
    const registry = createCatalogRegistry(fixture());
    const result = resolveProduct({ registry, product: ref("service-monthly"), quantity: 3 });
    expect(result).toMatchObject({ quantity: 3, amountMinor: 597, currency: "eur" });
    expect(result.effects).toHaveLength(registry.getPackage(ref("base-pack")).effects.length);
    expect(() => resolveProduct({ registry, product: ref("service-monthly"), quantity: 11 })).toThrow();
  });
});

describe("legacy storefront compatibility", () => {
  it("retains current plan and add-on prices, trial periods, quantities and limits", () => {
    const registry = getCatalogRegistry();
    for (const plan of Object.values(TEAM_PLANS)) {
      const product = registry.getSale(`plan.${plan.id}.month`);
      expect(product.price.amountMinor).toBe(plan.amount);
      expect(product.price.currency).toBe(plan.currency);
      expect(product.trialDays).toBe(plan.trialDays);
      const result = combineEntitlements({ registry, effects: resolveLegacyPackages({ registry, planId: plan.id, active: true }) });
      for (const [field, amount] of Object.entries(plan.limits)) {
        expect(result).toContainEqual(expect.objectContaining({ id: `workspace.${field}`, amount }));
      }
      if (plan.amount > 0 && registry.document.sales.some((sale) => sale.id === `plan.${plan.id}.year`)) {
        expect(registry.getSale(`plan.${plan.id}.year`).price.amountMinor).toBe(getPlanAmount({ plan, interval: "year" }));
      }
    }
    for (const addon of Object.values(TEAM_ADDONS)) {
      const product = registry.getSale(`addon.${addon.id}.month`);
      expect(product.price.amountMinor).toBe(addon.amount);
      expect(product.maximumQuantity).toBe(getAddonMaxQuantity(addon));
      if (registry.document.sales.some((sale) => sale.id === `addon.${addon.id}.year`)) {
        expect(registry.getSale(`addon.${addon.id}.year`).price.amountMinor).toBe(getAddonAmount({ addon, interval: "year" }));
      }
    }
  });

  it("combines legacy additive grants with a larger native base once", () => {
    const registry = getCatalogRegistry();
    const addon = Object.values(TEAM_ADDONS).find((entry) => (entry.limits?.seats ?? 0) > 0);
    if (!addon) {
      return;
    }
    const plans = Object.values(TEAM_PLANS).filter((plan) => plan.amount > 0).sort((a, b) => a.limits.seats - b.limits.seats);
    if (plans.length < 2) {
      return;
    }
    const effects = [
      ...resolveLegacyPackages({ registry, planId: plans[0].id, active: true, addons: { [addon.id]: 2 } }),
      ...resolveLegacyPackages({ registry, planId: plans[1].id, active: true }),
    ];
    const seats = combineEntitlements({ registry, effects }).find((entry) => entry.id === "workspace.seats");
    expect(seats).toMatchObject({ amount: plans[1].limits.seats + (addon.limits?.seats ?? 0) * 2 });
  });

  it("uses Free only for absent or inactive known plans and refuses unknown paid plans", () => {
    const registry = getCatalogRegistry();
    const free = registry.getSale("plan.free.month");
    expect(resolveLegacyPackages({ registry, planId: null, active: true })).toEqual(resolveProduct({ registry, product: free }).effects);
    const paid = Object.values(TEAM_PLANS).find((plan) => plan.amount > 0);
    if (paid) {
      expect(resolveLegacyPackages({ registry, planId: paid.id, active: false })).toEqual(resolveProduct({ registry, product: free }).effects);
    }
    for (const active of [false, true]) {
      expect(() => resolveLegacyPackages({ registry, planId: "missing-paid-plan", active })).toThrow("catalog_unknown_definition");
    }
  });

  it("never reinterprets legacy subscription terms from the current sales selection", () => {
    const document = structuredClone(getCatalogRegistry().document);
    const paid = Object.values(TEAM_PLANS).find((plan) => plan.amount > 0);
    if (!paid) {
      return;
    }
    document.sales = [];
    const registry = createCatalogRegistry(document);
    const effects = resolveLegacyPackages({ registry, planId: paid.id, active: true });
    const seats = combineEntitlements({ registry, effects }).find((entry) => entry.id === "workspace.seats");
    expect(seats).toMatchObject({ amount: paid.limits.seats });
  });
});
