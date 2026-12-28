/** @aiPurpose Keep documented reference packages executable with native source fulfillment. */
import { expect, test } from "vitest";
import credit from "@xsaas/app/catalog/packages/promotion-reference-credit-unit/1.json";
import trial from "@xsaas/app/catalog/packages/promotion-reference-trial/1.json";
import credit7d from "@xsaas/app/catalog/packages/promotion-reference-credit-7d/1.json";
import trialQuota from "@xsaas/app/catalog/packages/promotion-reference-trial-quota/1.json";
import wallet from "@xsaas/app/catalog/wallets/credits/1.json";
import access from "@xsaas/app/catalog/entitlements/reference.operation-access/1.json";
import quota from "@xsaas/app/catalog/entitlements/reference.monthly-operations/1.json";
import { catalogDocumentSchema, createCatalogRegistry } from "@xsaas/saas-server/modules/billing/catalog/index.ts";
import { selectLedgerEffects, selectSourceGrant } from "@xsaas/saas-server/modules/billing/fulfillment/selector.ts";

const START = Date.UTC(2028, 0, 31);
const DAY = 86_400_000;

test("reference credit quantity and trial lifetime use the published immutable recipes", () => {
  const document = catalogDocumentSchema.parse({ schemaVersion: 1, entitlements: [access], wallets: [wallet],
    packages: [credit, trial], products: [], meters: [], sales: [] });
  const registry = createCatalogRegistry(document);
  const input = { source: { kind: "promotion", rewardId: "reference" } as const, target: { workspaceId: "personal" },
    startsAt: START, expiresAt: null, quantity: 20 };
  const selected = selectSourceGrant({ input: { ...input, packageRef: { id: credit.id, revision: credit.revision } }, registry });
  expect(selected).toHaveLength(1);
  expect(selected[0]).toMatchObject({ sourceKind: "promotion", actorId: "system:promotion", quantity: 20, expiresAt: START + 2 * DAY });
  expect(selectLedgerEffects({ effect: selected[0], registry })[0].amount).toBe(20);
  const trialEffects = selectSourceGrant({ input: { ...input, quantity: 1, expiresAt: START + 7 * DAY,
    packageRef: { id: trial.id, revision: trial.revision } }, registry });
  expect(trialEffects[0]).toMatchObject({ startsAt: START, expiresAt: START + 7 * DAY, sourceKind: "promotion" });
  expect(document.sales).toEqual([]);
  expect(document.products).toEqual([]);
});

test("seven-day welcome credits and trial quota use separate grant windows", () => {
  const document = catalogDocumentSchema.parse({ schemaVersion: 1, entitlements: [access, quota], wallets: [wallet],
    packages: [credit7d, trialQuota], products: [], meters: [], sales: [] });
  const registry = createCatalogRegistry(document);
  const input = { source: { kind: "promotion", rewardId: "seven-day-reference" } as const, target: { workspaceId: "personal" }, startsAt: START };
  const credits = selectSourceGrant({ input: { ...input, packageRef: { id: credit7d.id, revision: credit7d.revision }, quantity: 100, expiresAt: null }, registry });
  expect(selectLedgerEffects({ effect: credits[0], registry })[0]).toMatchObject({ amount: 100, expiresAt: START + 7 * DAY });
  const trialEffects = selectSourceGrant({ input: { ...input, packageRef: { id: trialQuota.id, revision: trialQuota.revision }, quantity: 1, expiresAt: START + 7 * DAY }, registry });
  expect(trialEffects.map((effect) => effect.effect.kind)).toEqual(["feature", "period_quota", "period_quota"]);
  expect(trialEffects.every((effect) => effect.expiresAt !== null && effect.expiresAt <= START + 7 * DAY)).toBe(true);
  expect(trialEffects.every((effect) => effect.effect.kind !== "credit_grant")).toBe(true);
});
