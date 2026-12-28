import "server-only";

import { publicSiteChangelogMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { SITE_NAME, SITE_URL } from "@xsaas/app/config/constants.ts";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { sortBlogPosts } from "@xsaas/saas-server/modules/content/blog/index.ts";
import type { ContentService } from "@xsaas/saas-server/modules/content/index.ts";
import { escapeHtml } from "@xsaas/saas-server/runtime/utils/escape-html.ts";
import { absoluteLocalizedUrl } from "@xsaas/i18n/absolute-localized-url.ts";

export const BLOG_FEED_LIMIT = 50;

export function getBlogFeedPath(locale: Locale): string {
  return `/feed.xml?locale=${locale}`;
}

export async function buildBlogFeed({ locale, content }: { locale: Locale; content: Pick<ContentService, "listCollection"> }): Promise<BlogFeedResult> {
  const collection = await content.listCollection({ collection: "blog", locale });
  if (collection.kind === "disabled") {
    return { kind: "disabled" };
  }
  if (collection.kind === "failure") {
    return { kind: "unavailable" };
  }

  const t = await getMessages({ locale, module: publicSiteChangelogMessages });
  const items = sortBlogPosts(collection.items).slice(0, BLOG_FEED_LIMIT).map(({ facts }) => {
    if (facts.route.state !== "served") {
      return "";
    }
    const url = escapeXmlText(absoluteLocalizedUrl({ pathname: facts.route.key.pathname, locale }));
    const publishedAt = facts.publishedAt ? Date.parse(facts.publishedAt) : NaN;
    return [
      "<item>",
      `<title>${escapeXmlText(facts.title)}</title>`,
      `<link>${url}</link>`,
      `<guid isPermaLink="true">${url}</guid>`,
      facts.description ? `<description>${escapeXmlText(facts.description)}</description>` : "",
      Number.isFinite(publishedAt) ? `<pubDate>${new Date(publishedAt).toUTCString()}</pubDate>` : "",
      "</item>",
    ].filter(Boolean).join("\n");
  });

  return {
    kind: "ready",
    xml: [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
      "<channel>",
      `<title>${escapeXmlText(`${SITE_NAME} · ${t.feed.title()}`)}</title>`,
      `<link>${escapeXmlText(absoluteLocalizedUrl({ pathname: "/blog", locale }))}</link>`,
      `<description>${escapeXmlText(t.feed.description())}</description>`,
      `<language>${escapeXmlText(locale)}</language>`,
      `<atom:link href="${escapeXmlText(`${SITE_URL.replace(/\/$/, "")}${getBlogFeedPath(locale)}`)}" rel="self" type="application/rss+xml" />`,
      ...items,
      "</channel>",
      "</rss>",
    ].join("\n"),
  };
}

function escapeXmlText(value: string): string {
  // XML 1.0 cannot represent most control characters or unpaired surrogates, even as entities.
  return escapeHtml(value.replace(/[^\u0009\u000A\u000D\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, ""));
}

type BlogFeedResult = { kind: "ready"; xml: string } | { kind: "disabled" } | { kind: "unavailable" };
