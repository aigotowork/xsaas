/** @aiPurpose Pin trusted promotion recipe, quantity, target and fixed-window rules without I/O. */
import { describe, expect, test } from "vitest";
import type { CatalogDocument, PackageEffect } from "../catalog/contracts";
import { createCatalogRegistry } from "../catalog/registry";
import { PROMOTION_SYSTEM_ACTOR_ID, type GrantFromSourceInput } from "./contracts";
import { selectLedgerEffects, selectSourceGrant } from "./selector";

const START = Date.UTC(2026, 0, 31);
const END = Date.UTC(2026, 2, 31);
const WALLET = { id: "reward-credit", revision: 1 };
const PACKAGE = { id: "reward-package", revision: 1 };
const FEATURE = { id: "reward-feature", revision: 1 };
const QUOTA = { id: "reward-quota", revision: 1 };
const CREDIT: PackageEffect = { id: "credit", kind: "credit_grant", wallet: WALLET, amount: 2,
  eligibility: "explicit_grant", schedule: { kind: "payment_once" }, expiry: { kind: "after_days", days: 7 } };
const INPUT: GrantFromSourceInput = { source: { kind: "promotion", rewardId: "durable-reward" },
  target: { workspaceId: "beneficiary" }, packageRef: PACKAGE, quantity: 3, startsAt: START, expiresAt: END };

describe("trusted promotion source selector", () => {
  test("scales explicit credits and grant windows with a truthful fixed system source", () => {
    const registry = createCatalogRegistry(document([
      CREDIT, { id: "feature", kind: "feature", entitlement: FEATURE, validity: "grant_window" },
      { id: "quota", kind: "period_quota", entitlement: QUOTA, amount: 3, mode: "add", validity: "grant_window" },
    ]));
    const effects = selectSourceGrant({ input: INPUT, registry });
    expect(effects).toHaveLength(4);
    expect(effects.every((effect) => effect.sourceKind === "promotion" && effect.sourceId === INPUT.source.rewardId
      && effect.actorId === PROMOTION_SYSTEM_ACTOR_ID && effect.quantity === INPUT.quantity)).toBe(true);
    expect(effects.flatMap((effect) => selectLedgerEffects({ effect, registry })).map((effect) => effect.amount)).toEqual([6, 1, 9, 9]);
    expect(effects[0].expiresAt).toBe(START + 7 * 86_400_000);
    expect(effects[2].quotaPeriod).toEqual({ start: START, end: Date.UTC(2026, 1, 28) });
    expect(effects[3].quotaPeriod).toEqual({ start: Date.UTC(2026, 1, 28), end: END });
    expect(selectSourceGrant({ input: INPUT, registry })).toEqual(effects);
  });

  test.each([0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1, NaN, Infinity])("rejects quantity %s", (quantity) => {
    expect(() => selectSourceGrant({ input: { ...INPUT, quantity }, registry: createCatalogRegistry(document([CREDIT])) })).toThrow("invalid_source_grant");
  });

  test.each<PackageEffect>([
    { ...CREDIT, eligibility: "paid_coverage" },
    { ...CREDIT, schedule: { kind: "recurring", interval: "month", anchor: "subscription_start" } },
    { id: "access", kind: "feature", entitlement: FEATURE, validity: "subscription_access" },
    { id: "quota", kind: "period_quota", entitlement: QUOTA, amount: 3, mode: "add", validity: "subscription_access" },
  ])("refuses payment-only or subscription recipe $id", (effect) => {
    expect(() => selectSourceGrant({ input: INPUT, registry: createCatalogRegistry(document([effect])) })).toThrow("source_recipe_requires_explicit_grant");
  });

  test("rejects wallet maximum, unsafe multiplication and quota overflow during preview", () => {
    const registry = createCatalogRegistry(document([CREDIT]));
    expect(() => selectSourceGrant({ input: { ...INPUT, quantity: 51 }, registry })).toThrow("amount_exceeds_unit");
    expect(() => selectSourceGrant({ input: { ...INPUT, quantity: Number.MAX_SAFE_INTEGER }, registry })).toThrow("amount_exceeds_unit");
    const quota = createCatalogRegistry(document([{ id: "quota", kind: "period_quota", entitlement: QUOTA, amount: 3, mode: "add", validity: "grant_window" }]));
    expect(() => selectSourceGrant({ input: { ...INPUT, quantity: 34 }, registry: quota })).toThrow("amount_exceeds_unit");
  });

  test("requires original finite quota expiry and exact target scope", () => {
    const registry = createCatalogRegistry(document([{ id: "quota", kind: "period_quota", entitlement: QUOTA, amount: 3, mode: "add", validity: "grant_window" }]));
    expect(() => selectSourceGrant({ input: { ...INPUT, expiresAt: null }, registry })).toThrow("quota_requires_end");
    expect(() => selectSourceGrant({ input: { ...INPUT, expiresAt: START }, registry })).toThrow("invalid_grant");
    expect(() => selectSourceGrant({ input: { ...INPUT, target: { ...INPUT.target, resource: { kind: "project", id: "other" } } }, registry })).toThrow("target_scope_mismatch");
  });

  test.each([{ kind: "never" }, { kind: "after_days", days: 7 }] as const)("source expiry caps recipe $kind without extending its original window", (expiry) => {
    const registry = createCatalogRegistry(document([{ ...CREDIT, expiry }]));
    const expiresAt = START + 2 * 86_400_000;
    const [effect] = selectSourceGrant({ input: { ...INPUT, expiresAt }, registry });
    expect(effect.expiresAt).toBe(expiresAt);
    expect(selectLedgerEffects({ effect, registry })[0].expiresAt).toBe(expiresAt);
    expect(selectSourceGrant({ input: { ...INPUT, expiresAt: null }, registry })[0].expiresAt).toBe(expiry.kind === "never" ? null : START + 7 * 86_400_000);
  });
});

function document(effects: PackageEffect[]): CatalogDocument {
  return { schemaVersion: 1, wallets: [{ ...WALLET, name: "Reward credit", kind: "credit_wallet", scope: { kind: "workspace" },
    unit: { id: "credit", maximum: 100 }, consumption: "earliest_expiry_first" }],
  entitlements: [{ ...FEATURE, name: "Feature", kind: "feature", scope: { kind: "workspace" }, combination: "union" },
    { ...QUOTA, name: "Calls", kind: "period_quota", scope: { kind: "workspace" }, unit: { id: "call", maximum: 100 },
      period: { interval: "month", anchor: "subscription_start" }, combination: "max_base_plus_sum" }],
  packages: [{ ...PACKAGE, name: "Reward", kind: "package", effects }], products: [], meters: [], sales: [] };
}
