/** @aiPurpose Preserve URL filter drafts and accessible control labels across the administration locales. */
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test, vi } from "vitest";

import { LOCALES } from "@xsaas/app/config/i18n/config.ts";
import { loadCatalog } from "@xsaas/i18n/message-catalogs.ts";
import { AppIntlProvider } from "@xsaas/i18n/provider.tsx";
import { getTranslator } from "@xsaas/i18n/translator.ts";
import { parseAdminSeoQuery } from "@xsaas/saas-server/modules/seo/schemas/admin-seo-query.schema.ts";

import { SeoDirectoryFilters } from "./seo-directory-filters";

test.each(LOCALES)("renders the current filter draft and associated labels in %s", async (locale) => {
  const query = parseAdminSeoQuery({ q: "draft-query", sourceId: "source-fixture", page: "2" });
  if (!query.success) {
    throw new Error("Invalid filter fixture");
  }
  const messages = await loadCatalog(locale);
  const t = await getTranslator({ locale, namespace: "Client.Admin.Seo" });
  const html = renderToStaticMarkup(
    <AppIntlProvider locale={locale} messages={messages}>
      <SeoDirectoryFilters query={query.data} sources={["source-fixture"]} collections={[]} onApply={vi.fn()} onReset={vi.fn()} />
    </AppIntlProvider>,
  );
  expect(html).toContain('value="draft-query"');
  expect(html).toContain("source-fixture");
  for (const key of ["search", "contentLocale", "source", "collection", "publication", "indexable", "inSitemap", "reason", "issue", "pageSize", "apply", "reset"] as const) {
    expect(html).toContain(t(key));
  }
  const labels = [...html.matchAll(/<label\b[^>]*for="([^"]+)"/gu)];
  expect(labels).toHaveLength(10);
  for (const label of labels) {
    expect(html).toContain(`id="${label[1]}"`);
  }
  expect(html).not.toContain("Client.Admin.Seo.");
});
