import "server-only";

import type { Metadata } from "next";

import type { SeoResolution } from "../policy/contracts";

/** @aiUsage Map a resolved page without inheriting the layout's canonical or indexing policy. */
export function buildPageMetadata({ seo }: { seo: SeoResolution }) {
  // Vinext injects the deepest file image after merging metadata; an own images key blocks it.
  // Pages without a canonical suppress file images so error renders cannot pick up a parent card.
  const imageMetadata = seo.social.image
    ? { images: [{ ...seo.social.image }] }
    : seo.canonical ? {} : { images: [] };
  const types: Record<string, string> = {};
  if (seo.markdownAlternate) {
    types[seo.markdownAlternate.contentType] = seo.markdownAlternate.url;
  }
  const openGraph = {
    title: seo.social.title,
    description: seo.social.description,
    siteName: seo.openGraph.siteName,
    url: seo.social.url,
    locale: seo.openGraph.locale,
    alternateLocale: [...seo.openGraph.localeAlternates],
    ...imageMetadata,
  };

  return {
    title: { absolute: seo.documentTitle },
    description: seo.description,
    alternates: {
      canonical: seo.canonical,
      languages: { ...seo.languages },
      types,
    },
    openGraph: seo.openGraph.type === "article"
      ? {
        ...openGraph,
        type: "article",
        ...(seo.openGraph.publishedAt ? { publishedTime: seo.openGraph.publishedAt } : {}),
        ...(seo.openGraph.modifiedAt ? { modifiedTime: seo.openGraph.modifiedAt } : {}),
      }
      : { ...openGraph, type: "website" },
    twitter: {
      ...(seo.social.image ? { card: "summary_large_image" } : seo.canonical ? {} : { card: "summary" }),
      title: seo.social.title,
      description: seo.social.description,
      ...imageMetadata,
      creator: seo.twitterCreator,
    },
    robots: {
      ...seo.robots,
      googleBot: {
        ...seo.robots,
        "max-video-preview": -1,
        "max-image-preview": "large",
        "max-snippet": -1,
      },
    },
  } satisfies Metadata;
}
