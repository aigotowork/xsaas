import { describe, expect, it, vi } from "vitest";
import { createCatalogRegistry, type PackageEffect } from "@xsaas/saas-server/modules/billing/catalog/index.ts";
import { fixture, ref } from "@xsaas/saas-server/modules/billing/catalog/tests/fixtures.ts";
import { validateCampaignPackage } from "./catalog";

vi.mock("server-only", () => ({}));

describe("campaign reward recipe validation", () => {
  it("accepts explicit grants with canonical quantity scaling and per-grant expiry", () => {
    const registry = rewardRegistry(creditEffect());
    expect(validateCampaignPackage({ registry, reward: reward() })).toBe(true);
    expect(validateCampaignPackage({ registry, reward: { ...reward(), quantity: 100_000 } })).toBe(false);
  });

  it("rejects missing versions and payment-dependent recipes", () => {
    expect(validateCampaignPackage({ registry: rewardRegistry(creditEffect()), reward: { ...reward(), packageRef: { id: "missing", revision: 1 } } })).toBe(false);
    expect(validateCampaignPackage({ registry: rewardRegistry({ ...creditEffect(), eligibility: "paid_coverage" }), reward: reward() })).toBe(false);
    expect(validateCampaignPackage({ registry: rewardRegistry({ ...creditEffect(), schedule: { kind: "recurring", interval: "month", anchor: "subscription_start" } }), reward: reward() })).toBe(false);
  });

  it("rejects a subscription feature and accepts its explicit grant-window equivalent", () => {
    const base = { id: "feature", kind: "feature", entitlement: ref("export.access") } as const;
    expect(validateCampaignPackage({ registry: rewardRegistry({ ...base, validity: "subscription_access" }), reward: reward() })).toBe(false);
    expect(validateCampaignPackage({ registry: rewardRegistry({ ...base, validity: "grant_window" }), reward: reward() })).toBe(true);
  });

  it("requires a finite window for period quotas using Billing's actual selector", () => {
    const registry = rewardRegistry({ id: "quota", kind: "period_quota", entitlement: ref("messages.daily"), mode: "add", amount: 5, validity: "grant_window" });
    expect(validateCampaignPackage({ registry, reward: reward() })).toBe(false);
    expect(validateCampaignPackage({ registry, reward: { ...reward(), validitySeconds: 86_400 } })).toBe(true);
  });

  it("rejects recipes scoped to an unrelated resource", () => {
    const document = fixture();
    document.packages.push({ ...ref("reward-pack"), name: "Reward", kind: "package", effects: [creditEffect()] });
    document.wallets[0].scope = { kind: "resource", resourceType: "project" };
    for (const entitlement of document.entitlements) {
      entitlement.scope = { kind: "resource", resourceType: "project" };
    }
    document.meters[0].scope = { kind: "resource", resourceType: "project" };
    expect(validateCampaignPackage({ registry: createCatalogRegistry(document), reward: reward() })).toBe(false);
  });
});

function rewardRegistry(effect: PackageEffect) {
  const document = fixture();
  document.packages.push({ ...ref("reward-pack"), name: "Reward", kind: "package", effects: [effect] });
  return createCatalogRegistry(document);
}

function creditEffect(): Extract<PackageEffect, { kind: "credit_grant" }> {
  return { id: "tokens", kind: "credit_grant", wallet: ref("tokens"), amount: 25, schedule: { kind: "payment_once" }, eligibility: "explicit_grant", expiry: { kind: "after_days", days: 7 } };
}

function reward() {
  return { packageRef: ref("reward-pack"), quantity: 1, budgetUnits: 1, delaySeconds: 0 };
}
