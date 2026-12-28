import { expect, test } from "vitest";
import type { ActiveGrant } from "./contracts";
import { selectEntitlements } from "./selector";
import { createCatalogRegistry } from "../catalog/registry";

const target = { workspaceId: "workspace" };
const registry = createCatalogRegistry({ schemaVersion: 1, entitlements: [1, 2].map((revision) => ({ id: "capacity", revision, name: "Capacity", kind: "capacity", scope: { kind: "workspace" }, unit: { id: "item", maximum: 1000 }, combination: "max_base_plus_sum" })), wallets: [], packages: [], products: [], meters: [], sales: [] });
function grant(input: Partial<ActiveGrant>): ActiveGrant {
  return { id: "grant", target, packageRef: { id: "package", revision: 1 }, entitlementRef: { id: "capacity", revision: 1 }, effectId: "effect", kind: "capacity", mode: "base", amount: 10, startsAt: 0, expiresAt: 100, revokedAt: null, sourceId: "source", ...input };
}

test("combines maximum base plus increments with exact scope and validity", () => {
  const summary = selectEntitlements({ target, registry, now: 50, grants: [
    grant({ id: "first", amount: 10 }), grant({ id: "second", amount: 20 }),
    grant({ id: "extra", mode: "add", amount: 3 }), grant({ id: "expired", expiresAt: 50, amount: 100 }),
    grant({ id: "revoked", revokedAt: 49, amount: 100 }),
    grant({ id: "other_workspace", target: { workspaceId: "other" }, amount: 100 }),
    grant({ id: "resource", target: { ...target, resource: { kind: "document", id: "doc" } }, amount: 100 }),
  ] });
  expect(summary.entitlements[0].amount).toBe(23);
  expect(summary.entitlements[0].grantIds).toEqual(["first", "second", "extra"]);
  expect(summary.grants.map((entry) => entry.status)).toEqual(["active", "active", "active", "expired", "revoked"]);
});

test("retains source revisions while combining compatible semantic IDs", () => {
  const summary = selectEntitlements({ target, registry, now: 50, grants: [grant({}), grant({ id: "new", entitlementRef: { id: "capacity", revision: 2 }, amount: 30 }), grant({ id: "future", startsAt: 51 })] });
  expect(summary.entitlements.map((entry) => entry.amount)).toEqual([30]);
  expect(summary.entitlements[0].definitions).toHaveLength(2);
  expect(summary.grants[2].status).toBe("scheduled");
});
