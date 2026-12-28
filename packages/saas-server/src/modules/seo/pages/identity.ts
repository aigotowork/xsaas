/** @aiPurpose Compare structured source/page identities without changing served URLs. */
import { SEO_PATH_MAX_LENGTH } from "@xsaas/app/config/constants/seo.ts";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import type { CandidateRef, PageFacts, PageKey } from "./contracts";

/** @aiUsage Use as an internal map key, never as a public candidate identifier. */
export function candidateRefKey(candidate: CandidateRef): string {
  return JSON.stringify([candidate.source.kind, candidate.source.sourceId, candidate.source.recordId, candidate.contentLocale]);
}

/** @aiUsage Match URL spelling aliases when detecting route ownership conflicts. */
export function pageKeyKey(key: PageKey): string {
  return JSON.stringify([key.locale, decodeURIComponent(key.pathname)]);
}

/** @aiUsage Validate locale-free route paths before generating URLs or cache keys. */
export function isValidPagePathname(pathname: string): boolean {
  if (!pathname.startsWith("/") || pathname.length > SEO_PATH_MAX_LENGTH || /[?#\\\u0000-\u0020]/u.test(pathname)
    || pathname.includes("//") || (pathname !== "/" && pathname.endsWith("/"))) {
    return false;
  }
  try {
    return pathname.split("/").every((segment) => {
      const decoded = decodeURIComponent(segment);
      return decoded !== "." && decoded !== ".." && !/[\/\\\u0000-\u0020]/u.test(decoded);
    });
  } catch {
    return false;
  }
}

/** @aiUsage Drafts, fallback renders and disabled sources do not own a public route. */
export function isPublicRouteOwner({ page, sourceEnabled, enabledLocales }: {
  page: PageFacts; sourceEnabled: boolean; enabledLocales: ReadonlySet<Locale>;
}): boolean {
  return sourceEnabled && page.publication.state === "published" && page.access === "public"
    && page.route.state === "served" && page.route.rendition === "real"
    && enabledLocales.has(page.route.key.locale) && enabledLocales.has(page.candidate.contentLocale);
}
