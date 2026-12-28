import { describe, expect, it } from "vitest";

import { cloneCatalogDraft, createCatalogDraft, exportCatalogDraft, exportCatalogDraftFiles, validateCatalogDraft } from "../drafts";
import { createCatalogRegistry } from "../registry";
import { fixture, ref } from "./fixtures";

describe("admin catalog drafts", () => {
  it.each(["feature", "capacity", "period_quota", "credit_wallet", "package", "subscription", "one_time", "meter"] as const)("initializes an editable %s with the shared schema", (kind) => {
    const registry = createCatalogRegistry(fixture());
    const draft = createCatalogDraft({ kind, id: "new-definition", name: "New definition", registry });
    expect(validateCatalogDraft({ registry, draft })).toMatchObject({ success: true });
    expect(JSON.parse(exportCatalogDraft({ registry, draft }))).toEqual(draft);
    const files = exportCatalogDraftFiles({ registry, draft });
    expect(files).toHaveLength(1);
    expect(files[0].path).toMatch(/^src\/catalog\/[^/]+\/new-definition\/1\.json$/);
    expect(JSON.parse(files[0].json)).toMatchObject({ id: "new-definition", revision: 1 });
  });

  it("clones a released version into the next revision without mutating its original", () => {
    const registry = createCatalogRegistry(fixture());
    const draft = cloneCatalogDraft({ collection: "packages", ref: ref("base-pack"), registry });
    expect(draft.packages[0].revision).toBe(2);
    draft.packages[0].name = "Changed";
    expect(registry.getPackage(ref("base-pack")).name).toBe("Base");
    expect(validateCatalogDraft({ registry, draft }).success).toBe(true);
    expect(() => cloneCatalogDraft({ collection: "packages", ref: ref("missing"), registry })).toThrow("catalog_unknown_definition");
  });

  it("rejects replacing a released reference, broken references and changed units", () => {
    const registry = createCatalogRegistry(fixture());
    const replacement = cloneCatalogDraft({ collection: "packages", ref: ref("base-pack"), registry });
    replacement.packages[0].revision = 1;
    expect(validateCatalogDraft({ registry, draft: replacement })).toMatchObject({ success: false });
    expect(() => exportCatalogDraft({ registry, draft: replacement })).toThrow("catalog_duplicate");
    const changed = cloneCatalogDraft({ collection: "wallets", ref: ref("tokens"), registry });
    changed.wallets[0].unit.id = "dollar";
    expect(validateCatalogDraft({ registry, draft: changed })).toMatchObject({ success: false, issues: [expect.stringContaining("catalog_semantic_id_changed")] });
    const unresolved = createCatalogDraft({ registry, kind: "subscription", id: "new", name: "New" });
    unresolved.products[0].packages = [ref("missing")];
    expect(validateCatalogDraft({ registry, draft: unresolved })).toMatchObject({ success: false, issues: [expect.stringContaining("catalog_unknown_definition")] });
  });

  it("requires a row in every release collection and rejects scripts", () => {
    const registry = createCatalogRegistry(fixture());
    expect(validateCatalogDraft({ registry, draft: { schemaVersion: 1 } })).toMatchObject({ success: false });
    const draft = createCatalogDraft({ registry, kind: "feature", id: "new", name: "New" });
    expect(validateCatalogDraft({ registry, draft: { ...draft, sql: "SELECT 1" } })).toMatchObject({ success: false });
  });

  it("identifies a nested invalid draft field with its dotted path", () => {
    const registry = createCatalogRegistry(fixture());
    const draft = createCatalogDraft({ registry, kind: "subscription", id: "new", name: "New" });
    draft.products[0].price.currency = "USD";

    expect(validateCatalogDraft({ registry, draft })).toMatchObject({
      success: false,
      issues: [expect.stringMatching(/^products\.0\.price\.currency: /)],
    });
  });
});
