/** @aiPurpose Verify that code-owned API metadata satisfies the SEO directory's real input contract. */
import { expect, test, vi } from "vitest";
import { DEFAULT_LOCALE, ENABLED_LOCALES } from "@xsaas/app/config/i18n/config.ts";
import { apiOperationPathname } from "@xsaas/saas-server/runtime/operation/reference-paths.ts";
import { assemblePageDirectory } from "@xsaas/saas-server/modules/seo/pages/index.ts";
import { pageFactsSchema } from "@xsaas/saas-server/modules/seo/schemas/seo.schema.ts";
import { collectCodePageFacts, readCodePageFacts } from "./code";

const operations = vi.hoisted(() => [
  { operationId: "listWidgets", summary: "List widgets", description: "Detailed API behavior. ".repeat(40) },
  { operationId: "longSummary", summary: "A detailed operation summary. ".repeat(20), description: "Detailed behavior." },
  { operationId: "missingSummary", description: "Detailed API behavior. ".repeat(40) },
]);

vi.mock("server-only", () => ({}));
vi.mock("@xsaas/saas-server/runtime/http/openapi/document.ts", () => ({
  apiDocument: () => ({ paths: Object.fromEntries(operations.map((operation) => [
    `/api/v1/${operation.operationId}`, { get: operation },
  ])) }),
}));

test.each(operations)("projects bounded SEO facts for $operationId in every enabled locale", async (operation) => {
  const facts = await readCodePageFacts({ pathname: apiOperationPathname(operation.operationId), locale: DEFAULT_LOCALE });
  expect(facts?.group).toHaveLength(ENABLED_LOCALES.length);
  for (const page of facts?.group ?? []) {
    expect(pageFactsSchema.safeParse(page).success).toBe(true);
  }
  if (operation.operationId === "listWidgets") {
    expect(facts?.page).toMatchObject({ title: operation.summary, description: operation.summary });
  }
});

test("API operation metadata cannot invalidate the complete code directory", async () => {
  const pages = await collectCodePageFacts();
  const directory = assemblePageDirectory({
    pages, sources: [{ sourceId: "code", state: "complete" }], audience: "public",
    configurationRevision: "fixture", contentRelease: "fixture", collectedAt: new Date(0).toISOString(),
  });
  expect(directory.diagnostics).toEqual([]);
  expect(directory.completeness).toBe("complete");
  for (const operation of operations) {
    expect(directory.pages.filter((page) => page.route.state === "served"
      && page.route.key.pathname === apiOperationPathname(operation.operationId))).toHaveLength(ENABLED_LOCALES.length);
  }
});
