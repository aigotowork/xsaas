/** @aiPurpose Pin exact-version deep links and safe continuous search return state. */
import { describe, expect, it } from "vitest";
import { catalogCollectionHref, catalogDetailHref, catalogReturnHref, parseCatalogQuery } from "./catalog-navigation";

describe("catalog navigation", () => {
  it("preserves exact query, version, page and selection through details", () => {
    const query = parseCatalogQuery({
      collection: "products",
      search: "a & b",
      revision: "2",
      sales: "offered",
      page: "3",
      pageSize: "10",
      selected: "products/product@2",
    });
    const href = catalogCollectionHref(query);
    const detail = catalogDetailHref({
      identity: { collection: "products", id: "product", revision: 2 },
      returnTo: href,
    });
    expect(catalogReturnHref(href)).toBe(href);
    expect(
      new URL(detail, "https://catalog.test").searchParams.get("returnTo"),
    ).toBe(href);
    expect(
      parseCatalogQuery(
        Object.fromEntries(new URL(href, "https://catalog.test").searchParams),
      ),
    ).toEqual(query);
  });

  it("refuses foreign, malformed or unbounded return destinations", () => {
    for (const path of [
      "https://example.com",
      "//example.com",
      "/admin/billing/catalog/../../users",
      "/admin/billing/catalog?revision=-1",
      "a".repeat(16_385),
    ]) {
      expect(catalogReturnHref(path)).toBe("/admin/billing/catalog");
    }
    expect(() => parseCatalogQuery({ search: "a".repeat(301) })).toThrow();
    expect(() =>
      parseCatalogQuery({ collection: ["products", "packages"] }),
    ).toThrow();
  });

  it("retains a localized search through the bindings detour", () => {
    const href = catalogCollectionHref(
      parseCatalogQuery({ search: "商品".repeat(100) }),
    );
    const bindings = `/admin/billing/catalog/bindings?${new URLSearchParams({ returnTo: href })}`;
    expect(catalogReturnHref(bindings)).toBe(bindings);
  });
});
