/** @aiPurpose Give code pages the same declared facts and SEO policy as the directory. */
import "server-only";

import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import type { readCodePageFacts as ReadCodePageFacts } from "@xsaas/saas-server/modules/content/index.ts";
import type { SeoPageService } from "../pages/contracts";
import { buildPageMetadata } from "./metadata";

/** @aiUsage Read one registered route's language group; never enumerate the whole directory. */
export async function buildDeclaredPageMetadata({ pathname, locale, seo, readCodePageFacts }: { pathname: string; locale: Locale; seo: Pick<SeoPageService, "resolveContentPageSeo">; readCodePageFacts: typeof ReadCodePageFacts }) {
  const facts = await readCodePageFacts({ pathname, locale });
  if (!facts) {
    throw new Error(`Code page declaration missing: ${pathname}`);
  }
  return buildPageMetadata({ seo: await seo.resolveContentPageSeo(facts) });
}
