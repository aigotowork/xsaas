import { createApplicationContentService } from "@xsaas/saas-server/composition/content/index.ts";
import "server-only";

import { DEFAULT_LOCALE, isEnabledLocale } from "@xsaas/app/config/i18n/config.ts";
import { buildBlogFeed } from "@xsaas/saas-server/modules/public-site/index.ts";

export async function GET(request: Request) {
  const locale = new URL(request.url).searchParams.get("locale") ?? DEFAULT_LOCALE;
  if (!isEnabledLocale(locale)) {
    return new Response("NOT_FOUND", { status: 404, headers: { "cache-control": "no-store" } });
  }

  try {
    const feed = await buildBlogFeed({ locale, content: createApplicationContentService() });
    if (feed.kind === "disabled") {
      return new Response("NOT_FOUND", { status: 404, headers: { "cache-control": "no-store" } });
    }
    if (feed.kind === "unavailable") {
      return new Response("BLOG_CONTENT_UNAVAILABLE", { status: 503, headers: { "cache-control": "no-store" } });
    }
    return new Response(feed.xml, {
      headers: { "content-type": "application/rss+xml; charset=utf-8", "cache-control": "no-store" },
    });
  } catch {
    return new Response("BLOG_CONTENT_UNAVAILABLE", { status: 503, headers: { "cache-control": "no-store" } });
  }
}
