import { expect, test, vi } from "vitest";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import { absoluteLocalizedUrl } from "@xsaas/i18n/absolute-localized-url.ts";
vi.mock("server-only", () => ({}));
const { buildDocsArticleGraph } = await import("./docs-json-ld");

test("uses an explicit file Docs root without querying CMS navigation", async () => {
  const rootPathname = "/docs/file-guides";
  const pathname = `${rootPathname}/setup`;
  const graph = await buildDocsArticleGraph({ locale: DEFAULT_LOCALE, rootPathname, pathname, name: "Setup", description: "File setup", sections: ["Install"] });
  const article = graph["@graph"].find((node) => node["@type"] === "TechArticle");
  expect(article).toMatchObject({ url: absoluteLocalizedUrl({ pathname, locale: DEFAULT_LOCALE }), articleSection: ["Install"] });
  expect(article).not.toHaveProperty("datePublished");
  expect(article).not.toHaveProperty("dateModified");
  expect(JSON.stringify(graph)).toContain(absoluteLocalizedUrl({ pathname: rootPathname, locale: DEFAULT_LOCALE }));
});
