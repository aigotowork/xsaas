/** @aiPurpose Gate machine discovery with build-proven MDX capabilities without loading content bodies. */
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import { isContentPathAllowed } from "../configuration.ts";
import type { FileContentRouteCapabilities } from "../file-types";

/** @aiPurpose Resolve a known file partition's Markdown guarantee. @aiUsage Null delegates to other sources; not-found never advertises Markdown. */
export function resolveFileMarkdownCapability({ capabilities, locale, pathname }: {
  capabilities: FileContentRouteCapabilities; locale: Locale; pathname: string;
}): "complete" | "unsupported" | "disabled" | "not-found" | null {
  const partition = capabilities.partitions.find((item) => isContentPathAllowed({ collection: item.collection, source: item.source, pathname }));
  if (!partition) {
    return null;
  }
  if (!partition.enabled) {
    return "not-found";
  }
  if (partition.source.kind !== "mdx") {
    return null;
  }
  return capabilities.pages.find((page) => page.locale === locale && page.pathname === pathname)?.markdown ?? "not-found";
}
