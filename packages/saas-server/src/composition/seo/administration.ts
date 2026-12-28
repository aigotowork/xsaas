/** @aiPurpose Authorize SEO administration reads and reuse one native directory basis. */
import "server-only";
import { cache } from "react";
import { requireAdmin } from "@xsaas/saas-server/composition/identity/current-session.ts";
import { absoluteLocalizedUrl } from "@xsaas/i18n/absolute-localized-url.ts";
import { createApplicationSeoPageService } from "./index";
import { selectAdminInventory, selectAdminPage, selectAdminPathChildren, type CandidateRef } from "@xsaas/saas-server/modules/seo/pages/index.ts";

import { candidateRefSchema } from "@xsaas/saas-server/modules/seo/schemas/seo.schema.ts";
import { adminSeoQuerySchema, toInventoryQuery, type AdminSeoQuery } from "@xsaas/saas-server/modules/seo/schemas/admin-seo-query.schema.ts";

import { selectAdminSeoPublicPageKey } from "@xsaas/saas-server/modules/administration/seo/presentation.ts";

/** @aiPurpose Read global candidate counts from the actual service. @aiUsage SEO overview; counts are never inferred from the display window. */
export const readAdminSeoOverview = cache(async () => {
  await requireAdmin();
  return createApplicationSeoPageService().readAdminInventory({ query: { offset: 0, limit: 1 } });
});

/** @aiPurpose Project list, path groups and choices from the same authorized source read. @aiUsage SEO directory RSC only; the full basis never crosses the client boundary. */
export async function readAdminSeoDirectory({ query }: { query: AdminSeoQuery }) {
  await requireAdmin();
  const parsed = adminSeoQuerySchema.parse(query);
  const basis = await createApplicationSeoPageService().readAdminDirectoryBasis();
  const inventoryQuery = toInventoryQuery(parsed);
  const sources = basis.directory.sources.map((source) => source.sourceId);
  const collections = [...new Set(basis.rows.map((row) => row.page.collection))].sort();
  const unavailableFilter = (parsed.sourceId !== undefined && !sources.includes(parsed.sourceId))
    || (parsed.collection !== undefined && !collections.includes(parsed.collection));
  return {
    inventory: parsed.view === "list" ? selectAdminInventory({ basis, query: inventoryQuery }) : null,
    tree: parsed.view === "tree" ? selectAdminPathChildren({ basis, parentPath: parsed.parentPath, query: inventoryQuery }) : null,
    sources, collections, unavailableFilter,
  };
}

/** @aiPurpose Read the exact candidate and its source availability from one authorized basis. @aiUsage Framework and HTTP detail consumers share native selection and unavailable-source semantics. */
export async function readAdminSeoPage({ candidate }: { candidate: CandidateRef }) {
  await requireAdmin();
  const parsed = candidateRefSchema.parse(candidate);
  const basis = await createApplicationSeoPageService().readAdminDirectoryBasis();
  const source = basis.directory.sources.find((value) => value.sourceId === parsed.source.sourceId);
  if (source && source.state !== "complete") {
    return { row: null, source, readAt: basis.directory.collectedAt, publicHref: undefined };
  }
  const row = selectAdminPage({ basis, candidate: parsed });
  const publicKey = row ? selectAdminSeoPublicPageKey(row) : undefined;
  return { row, source, readAt: basis.directory.collectedAt, publicHref: publicKey ? absoluteLocalizedUrl(publicKey) : undefined };
}
