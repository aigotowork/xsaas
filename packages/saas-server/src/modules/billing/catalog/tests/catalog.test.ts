import { describe, expect, it } from "vitest";

import { loadCatalogSources } from "@xsaas/tooling/billing-catalog/check.ts";
import { getCatalogRegistry } from "../index";
import { catalogFromSources, createCatalogRegistry, validateCatalogManifest, validatePublishedCatalog } from "../registry";
import { fixture, ref, sourcesFor } from "./fixtures";

const published = await loadCatalogSources();

describe("catalog validation", () => {
  it("rejects missing and unversioned references instead of selecting a free product", () => {
    const document = fixture();
    document.products[0].packages = [ref("missing")];
    expect(() => createCatalogRegistry(document)).toThrow("catalog_unknown_definition");
    expect(() => getCatalogRegistry().getProduct(ref("unrecognized-paid-product"))).toThrow("catalog_unknown_definition");
    expect(() => getCatalogRegistry().getProduct({ id: "pro-monthly", revision: 0 })).toThrow("catalog_unknown_definition");
    expect(() => createCatalogRegistry({ ...fixture(), products: [{ ...fixture().products[0], packages: [{ id: "base-pack" }] }] })).toThrow();
  });

  it.each([
    { label: "duplicate definitions", change: (document: ReturnType<typeof fixture>) => { document.wallets.push(document.wallets[0]); } },
    { label: "duplicate effects", change: (document: ReturnType<typeof fixture>) => { document.packages[0].effects.push(document.packages[0].effects[0]); } },
    { label: "duplicate sales", change: (document: ReturnType<typeof fixture>) => { document.sales.push(document.sales[0]); } },
    { label: "missing sale product", change: (document: ReturnType<typeof fixture>) => { document.sales[0].product = ref("missing"); } },
    { label: "fractional price", change: (document: ReturnType<typeof fixture>) => { document.products[0].price.amountMinor = 1.5; } },
    { label: "unsafe price", change: (document: ReturnType<typeof fixture>) => { document.products[0].price.amountMinor = Number.MAX_SAFE_INTEGER + 1; } },
    { label: "overflowing price quantity", change: (document: ReturnType<typeof fixture>) => { document.products[0].price.amountMinor = Number.MAX_SAFE_INTEGER; } },
    { label: "invalid subscription period", change: (document: ReturnType<typeof fixture>) => { delete document.products[0].price.interval; } },
    { label: "invalid one-time recurring effect", change: (document: ReturnType<typeof fixture>) => { document.products[0].kind = "one_time"; delete document.products[0].price.interval; } },
    { label: "effect kind mismatch", change: (document: ReturnType<typeof fixture>) => { document.packages[0].effects[0] = { id: "wrong", kind: "feature", entitlement: ref("storage.capacity"), validity: "grant_window" }; } },
    { label: "effect exceeds unit maximum", change: (document: ReturnType<typeof fixture>) => { document.packages[1].effects[0] = { id: "too-large", kind: "capacity", entitlement: ref("storage.capacity"), mode: "base", amount: 10_001, validity: "grant_window" }; } },
    { label: "one-time credits with period-only expiry", change: (document: ReturnType<typeof fixture>) => { document.packages[3].effects[0] = { id: "wrong-expiry", kind: "credit_grant", wallet: ref("tokens"), amount: 25, schedule: { kind: "payment_once" }, eligibility: "paid_coverage", expiry: { kind: "grant_period_end" } }; } },
    { label: "meter wrong feature kind", change: (document: ReturnType<typeof fixture>) => { document.meters[0].requiredFeatures = [ref("storage.capacity")]; } },
    { label: "meter target mismatch", change: (document: ReturnType<typeof fixture>) => { document.meters[0].scope = { kind: "resource", resourceType: "document" }; } },
    { label: "meter maximum cost overflow", change: (document: ReturnType<typeof fixture>) => { document.meters[0].debits[0].strategy = { kind: "per_unit", amount: Number.MAX_SAFE_INTEGER }; } },
  ])("rejects $label", ({ change }) => {
    const document = fixture();
    change(document);
    expect(() => createCatalogRegistry(document)).toThrow();
  });

  it("rejects unsupported fields and strategies rather than silently dropping rules", () => {
    const document = fixture();
    expect(() => createCatalogRegistry({ ...document, script: "arbitrary-expression" })).toThrow();
    expect(() => createCatalogRegistry({ ...document, meters: [{ ...document.meters[0], debits: [{ kind: "credit", wallet: ref("tokens"), strategy: { kind: "expression", expression: "usage * 2" } }] }] })).toThrow();
  });

  it.each(["kind", "unit", "scope", "period"])("requires a new semantic id when %s changes", (field) => {
    const document = fixture();
    const original = field === "period" ? document.entitlements[2] : document.entitlements[1];
    const next = structuredClone(original);
    next.revision = 2;
    if (field === "kind") {
      document.entitlements.push({ id: original.id, revision: 2, name: "Changed", scope: { kind: "workspace" }, kind: "feature", combination: "union" });
    } else {
      if (field === "scope") {
        next.scope = { kind: "resource", resourceType: "asset" };
      } else if (field === "unit" && "unit" in next) {
        next.unit.id = "megabyte";
      } else if (field === "period" && "period" in next) {
        next.period.interval = "day";
      }
      document.entitlements.push(next);
    }
    expect(() => createCatalogRegistry(document)).toThrow("catalog_semantic_id_changed");
  });

  it("keeps exact old references while accepting another revision with changed amounts", () => {
    const document = fixture();
    const next = structuredClone(document.packages[0]);
    next.revision = 2;
    next.effects = [{ id: "new-base", kind: "capacity", entitlement: ref("storage.capacity"), amount: 900, mode: "base", validity: "subscription_access" }];
    document.packages.push(next);
    const registry = createCatalogRegistry(document);
    expect(registry.getProduct(ref("service-monthly")).packages).toEqual([ref("base-pack")]);
    expect(registry.getPackage(ref("base-pack")).effects).toHaveLength(4);
    expect(registry.getPackage({ id: "base-pack", revision: 2 }).effects).toHaveLength(1);
    validatePublishedCatalog({ current: registry.document, baseline: fixture() });
    expect(Object.isFrozen(registry.document.packages[0].effects[0])).toBe(true);
  });

  it("supports registered resource scopes and rejects a product mixing different targets", () => {
    const document = fixture();
    const scope = { kind: "resource" as const, resourceType: "document" };
    document.entitlements.forEach((definition) => { definition.scope = scope; });
    document.wallets[0].scope = scope;
    document.meters[0].scope = scope;
    const registry = createCatalogRegistry(document);
    expect(registry.getEntitlement(ref("export.access")).scope).toEqual(scope);
    document.entitlements.push({ ...ref("workspace.other"), name: "Other", kind: "feature", scope: { kind: "workspace" }, combination: "union" });
    document.packages.push({ ...ref("workspace-pack"), name: "Workspace", kind: "package", effects: [{ id: "other", kind: "feature", entitlement: ref("workspace.other"), validity: "subscription_access" }] });
    document.products[0].packages.push(ref("workspace-pack"));
    expect(() => createCatalogRegistry(document)).toThrow("catalog_product_scope_mismatch");
  });

  it("requires a new product semantic id when the money unit changes", () => {
    const document = fixture();
    document.products.push({ ...document.products[0], revision: 2, price: { ...document.products[0].price, currency: "usd" } });
    expect(() => createCatalogRegistry(document)).toThrow("catalog_semantic_id_changed");
  });
});

describe("published release history", () => {
  it("compares original fields and dependencies and permits changing only new sales", () => {
    const original = sourcesFor(fixture());
    const current = structuredClone(original);
    current.manifest.sales = [];
    expect(validateCatalogManifest({ current, baseline: original }).document.sales).toEqual([]);
    const changed = fixture().products[0];
    changed.packages[0].revision += 1;
    current.sources["products/service-monthly/1.json"] = changed;
    expect(() => validateCatalogManifest({ current, baseline: original })).toThrow();
  });

  it("rejects mutation or deletion of a released definition", () => {
    const baseline = fixture();
    const changed = fixture();
    changed.products[0].price.amountMinor += 1;
    expect(() => validatePublishedCatalog({ current: changed, baseline })).toThrow("catalog_published_mutation");
    changed.products = [];
    expect(() => validatePublishedCatalog({ current: changed, baseline })).toThrow("catalog_published_mutation");
  });

  it("rejects renaming a retained release and permits appending a release", () => {
    const current = structuredClone(published);
    current.manifest.releases[0].id = "renamed";
    expect(() => validateCatalogManifest({ current, baseline: published })).toThrow("catalog_published_release_mutation");
    const extension = sourcesFor(fixture());
    const extended = {
      manifest: { ...published.manifest, releases: [...published.manifest.releases, ...extension.manifest.releases] },
      sources: { ...published.sources, ...extension.sources },
    };
    expect(validateCatalogManifest({ current: extended, baseline: published }).getProduct(ref("service-monthly"))).toBeDefined();
    expect(catalogFromSources(published).products).toHaveLength(getCatalogRegistry().document.products.length);
  });

  it("rejects missing, unlisted and renamed definition files", () => {
    const missing = structuredClone(published);
    const path = missing.manifest.releases[0].definitions[0];
    delete missing.sources[path];
    expect(() => catalogFromSources(missing)).toThrow("catalog_missing_source");
    const unlisted = structuredClone(published);
    unlisted.sources["packages/unlisted/1.json"] = {};
    expect(() => catalogFromSources(unlisted)).toThrow("catalog_unlisted_source");
    const renamed = structuredClone(published);
    renamed.sources[path] = { id: "wrong-name", revision: 1 };
    expect(() => catalogFromSources(renamed)).toThrow("catalog_source_identity_mismatch");
  });
});
