import "server-only";
import type { CmsContentReader } from "./contracts";
import type { CmsContentRepo } from "@xsaas/saas-server/modules/cms/repository/index.ts";
import type { CmsEntryReader } from "../entry/contracts";
import type { CmsNavigationReader } from "../navigation/contracts";
import type { CmsSearchService } from "../search/contracts";
export function createCmsContentReader({ store, entries, navigation, search }: {
  store: CmsContentRepo; entries: Pick<CmsEntryReader, "getCmsEntryById">; navigation: Pick<CmsNavigationReader, "getCmsNavigationRedirectByPath">; search: Pick<CmsSearchService, "searchCmsDocs">;
}): CmsContentReader {
  return {
    ...store,
    async readPublishedBody({ id, collection, locale }) {
      const entry = await entries.getCmsEntryById({ id });
      if (!entry || entry.status !== "published" || entry.collection !== collection || entry.locale !== locale) {
        return null;
      }
      const [{ buildCmsHtmlArtifacts }, { renderContentToMarkdown }] = await Promise.all([import("../rendering/cms-entry-artifacts"), import("../rendering/render-content-to-markdown")]);
      const { html, tableOfContents } = await buildCmsHtmlArtifacts({ content: entry.content });
      return { html, headings: tableOfContents, markdown: renderContentToMarkdown(entry.content) };
    },
    async findDocsRedirect({ pathname }) { const redirect = await navigation.getCmsNavigationRedirectByPath({ navigationKey: "docs", path: pathname }); return redirect ? { toPath: redirect.toPath, statusCode: redirect.statusCode } : null; },
    searchDocs: (input) => search.searchCmsDocs(input),
  };
}
