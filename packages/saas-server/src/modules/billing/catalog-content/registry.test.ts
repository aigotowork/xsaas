/** @aiPurpose Pin content identity, locale isolation, bounds and rule separation. */
import { describe, expect, it } from "vitest";
import { fixture } from "../catalog/tests/fixtures";
import { createCatalogContentRegistry } from "./registry";

describe("catalog content", () => {
  const document = fixture();
  const product = document.products[0];
  const content = {
    collection: "products" as const,
    id: product.id,
    revision: product.revision,
    locale: "en" as const,
    summary: "For teams exporting records",
    description:
      "Explains the purpose; the catalog defines prices and effects.",
    usageNotes: ["Review the fixed rules before offering this version."],
  };
  const path = `en/products/${product.id}/${product.revision}.json`;

  it("matches exact collection, revision and locale without falling back", () => {
    const registry = createCatalogContentRegistry({
      document,
      sources: { [path]: content },
    });
    expect(registry.get(content)).toEqual(content);
    expect(
      registry.get({ ...content, revision: product.revision + 1 }),
    ).toBeNull();
    expect(registry.get({ ...content, locale: "zh" })).toBeNull();
    expect(registry.get({ ...content, collection: "packages" })).toBeNull();
  });

  it("rejects source-path drift and unknown definitions", () => {
    expect(() =>
      createCatalogContentRegistry({
        document,
        sources: {
          [`zh/products/${product.id}/${product.revision}.json`]: content,
        },
      }),
    ).toThrow("catalog_content_identity_mismatch");
    const unknown = { ...content, revision: product.revision + 1 };
    expect(() =>
      createCatalogContentRegistry({
        document,
        sources: {
          [`en/products/${product.id}/${unknown.revision}.json`]: unknown,
        },
      }),
    ).toThrow("catalog_content_unknown_definition");
  });

  it("rejects rule/provider fields, oversized prose and unbounded notes", () => {
    for (const invalid of [
      { ...content, price: product.price },
      { ...content, summary: "a".repeat(301) },
      { ...content, description: "a".repeat(3001) },
      { ...content, usageNotes: Array.from({ length: 9 }, () => "note") },
      { ...content, usageNotes: ["a".repeat(601)] },
      { ...content, summary: "   " },
    ]) {
      expect(() =>
        createCatalogContentRegistry({
          document,
          sources: { [path]: invalid },
        }),
      ).toThrow();
    }
  });
});
