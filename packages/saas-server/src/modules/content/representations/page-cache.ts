import { MARKDOWN_PAGE_CACHE_PREFIX } from "@xsaas/saas-server/runtime/policy/cache/kv-prefixes.ts";
import { getBuildId } from "@xsaas/saas-server/runtime/utils/build-id.ts";

// The one key rule for converted page Markdown: the Worker branch writes it and a CMS publish
// purges it, so a second copy of this template would make a publish miss keys.
export function buildMarkdownPageCacheKey({ pathname }: { pathname: string }): string {
  return `${MARKDOWN_PAGE_CACHE_PREFIX}${getBuildId()}:${pathname}`;
}
