import type { CmsContentRepo } from "@xsaas/saas-server/modules/cms/repository/index.ts";
import type { CmsSearchResult } from "@xsaas/saas-server/modules/cms/model/index.ts";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";

import type { TableOfContentsItem } from "../rendering/table-of-contents-tree";

export interface CmsContentReader extends CmsContentRepo {
  readPublishedBody(input: { id: string; collection: "blog" | "docs"; locale: Locale }): Promise<{ html: string; headings: TableOfContentsItem[]; markdown: string } | null>;
  findDocsRedirect(input: { pathname: string }): Promise<{ toPath: string; statusCode: number } | null>;
  searchDocs(input: { query: string; limit: number; locale: Locale }): Promise<CmsSearchResult[]>;
}
