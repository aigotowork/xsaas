/** @aiPurpose Verify full-collection search and exact-version relationship meaning. */
import { describe, expect, it } from "vitest";
import { fixture } from "../catalog/tests/fixtures";
import { createCatalogContentRegistry } from "./registry";
import { inspectCatalog, searchCatalog } from "./selectors";
import type { CatalogConsoleQuery } from "@xsaas/saas-server/modules/billing/schemas/catalog-console.schema.ts";

describe("catalog projections", () => {
  const document = fixture();
  const product = document.products[0];
  const content = createCatalogContentRegistry({
    document,
    sources: {
      [`en/products/${product.id}/${product.revision}.json`]: {
        collection: "products",
        id: product.id,
        revision: product.revision,
        locale: "en",
        summary: "A searchable explanation",
        description: "Designed for archival work.",
        usageNotes: [],
      },
    },
  });
  const query: CatalogConsoleQuery = {
    collection: "products",
    search: "ARCHIVAL",
    sales: "all",
    page: 1,
    pageSize: 25,
  };

  it("searches localized prose across the whole selected collection", () => {
    expect(
      searchCatalog({ document, content, locale: "en", query }).map(
        (entry) => entry.id,
      ),
    ).toEqual([product.id]);
    expect(searchCatalog({ document, content, locale: "zh", query })).toEqual(
      [],
    );
    expect(
      searchCatalog({
        document,
        content,
        locale: "en",
        query: { ...query, sales: "not_offered" },
      }),
    ).toEqual([]);
    const large = {
      ...document,
      products: Array.from({ length: 120 }, (_, index) => ({
        ...product,
        id: `archive-${index}`,
      })),
    };
    expect(
      searchCatalog({
        document: large,
        content,
        locale: "en",
        query: { ...query, search: "archive-119" },
      })[0]?.id,
    ).toBe("archive-119");
  });

  it("keeps forward and reverse references pinned to exact versions", () => {
    const packageRef = product.packages[0];
    const additional = {
      ...document,
      packages: [
        ...document.packages,
        { ...document.packages[0], revision: packageRef.revision + 1 },
      ],
    };
    const original = inspectCatalog({
      document: additional,
      content,
      locale: "en",
      identity: { collection: "packages", ...packageRef },
    });
    const next = inspectCatalog({
      document: additional,
      content,
      locale: "en",
      identity: {
        collection: "packages",
        ...packageRef,
        revision: packageRef.revision + 1,
      },
    });
    expect(original?.dependents).toContainEqual({
      from: {
        collection: "products",
        id: product.id,
        revision: product.revision,
      },
      to: { collection: "packages", ...packageRef },
      kind: "contains",
    });
    expect(next?.dependents).toEqual([]);
    expect(original?.revisions.map((entry) => entry.revision)).toEqual([
      packageRef.revision + 1,
      packageRef.revision,
    ]);
    expect(
      inspectCatalog({
        document,
        content,
        locale: "en",
        identity: { collection: "products", id: product.id, revision: 999 },
      }),
    ).toBeNull();
  });

  it("distinguishes prerequisite features from debits and grant effects", () => {
    const meter = document.meters[0];
    const detail = inspectCatalog({
      document,
      content,
      locale: "en",
      identity: {
        collection: "meters",
        id: meter.id,
        revision: meter.revision,
      },
    });
    expect(detail?.dependencies.map((relation) => relation.kind)).toEqual([
      "requires",
      "debits",
    ]);
    const packageRef = product.packages[0];
    const packageDetail = inspectCatalog({
      document,
      content,
      locale: "en",
      identity: { collection: "packages", ...packageRef },
    });
    expect(
      packageDetail?.dependencies.every(
        (relation) => relation.kind === "grants" && relation.effectId,
      ),
    ).toBe(true);
  });
});
