import { INDEXED_DOCS_ROUTES } from "@xsaas/app/config/constants/public-site/docs-routes.ts";
import { DOCS_BASE_PATH } from "@xsaas/saas-server/modules/cms/navigation/docs-config.ts";

// The docs root and the docs app-route pages. No navigation tree names them, so the admin edge-HTML
// sweep and the CMS page purge (`selectCmsPagePurgeTargets`) both add them from here.
export const DOCS_EDGE_HTML_PATHNAMES = [
  DOCS_BASE_PATH,
  ...INDEXED_DOCS_ROUTES.map(({ pathname }) => pathname),
];
