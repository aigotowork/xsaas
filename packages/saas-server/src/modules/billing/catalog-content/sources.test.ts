/** @aiPurpose Check reviewed explanation files against actual immutable catalog definitions. */
import { expect, test, vi } from "vitest";
import { getCatalogRegistry } from "../catalog/index";
import { createCatalogContentRegistry } from "./registry";
import { catalogContentSources } from "@xsaas/app/server/catalog-content.ts";

vi.mock("server-only", () => ({}));

test("bundled explanations identify real fixed definitions and source paths", () => {
  expect(() =>
    createCatalogContentRegistry({
      document: getCatalogRegistry().document,
      sources: catalogContentSources,
    }),
  ).not.toThrow();
});
