import { expect, test, vi } from "vitest";
import manifest from "virtual:content-manifest";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import { createExampleContent } from "@xsaas/app/server/content.ts";
import { createExampleLibrary } from "@xsaas/app/server/library.ts";
import type { ContentCollectionResult } from "@xsaas/saas-server/modules/content/contracts.ts";

vi.mock("server-only", () => ({}));

test("the application injects the shared native publication service and its clock", async () => {
  const observedAt = new Date("2026-11-01T12:00:00.000Z");
  const content = createExampleContent();
  const library = createExampleLibrary({ content, now: () => observedAt });
  const result = await library.listArticles();
  const published = manifest.entries.find((entry) => entry.id === "field-notes")!;
  expect(published).toBeDefined();
  expect(result).toEqual({
    application: "example", observedAt,
    articles: [{ id: published.id, title: published.frontmatter.title, description: published.frontmatter.description, pathname: `/docs/${published.slug}` }],
  });
  expect(result.observedAt).toBe(observedAt);
  expect(manifest.entries.some((entry) => entry.id === "unpublished")).toBe(false);
  const article = await content.readByPath({ collection: "docs", locale: DEFAULT_LOCALE, pathname: result.articles[0].pathname });
  expect(article).toMatchObject({ kind: "found", value: { body: { format: "mdx" } } });
  expect(await content.readByPath({ collection: "docs", locale: DEFAULT_LOCALE, pathname: "/docs/unpublished" })).toEqual({ kind: "not-found" });
  expect(await content.readByPath({ collection: "docs", locale: DEFAULT_LOCALE, pathname: "/docs/missing" })).toEqual({ kind: "not-found" });
});

test.each<ContentCollectionResult>([
  { kind: "disabled" },
  { kind: "failure", source: { sourceId: "unavailable", state: "failed", failureCode: "unavailable" } },
])("a $kind publication source cannot be reported as an empty successful library", async (result) => {
  const listCollection = vi.fn(async () => result);
  const now = vi.fn(() => new Date());
  const library = createExampleLibrary({ content: { listCollection }, now });
  await expect(library.listArticles()).rejects.toMatchObject({ code: "INTERNAL_SERVER_ERROR" });
  expect(listCollection).toHaveBeenCalledExactlyOnceWith({ collection: "docs", locale: DEFAULT_LOCALE });
  expect(now).not.toHaveBeenCalled();
});
