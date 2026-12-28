import { describe, expect, test, vi } from "vitest";
import { mergeMetadata, mergeMetadataEntries, postProcessMetadata, renderMetadataToHtml } from "vinext/shims/metadata";
import { applyFileBasedMetadata } from "../../../../../../node_modules/vinext/dist/server/file-based-metadata.js";

import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import type { SeoResolution } from "../policy/contracts";

vi.mock("server-only", () => ({}));

const { buildPageMetadata } = await import("./metadata");

function resolution(overrides: Partial<SeoResolution> = {}): SeoResolution {
  return {
    candidate: {
      source: { kind: "code", sourceId: "site", recordId: "guide" },
      contentLocale: DEFAULT_LOCALE,
    },
    title: "Guide",
    documentTitle: "Guide | Example",
    description: "Guide description",
    canonical: "https://example.com/guide",
    languages: { [DEFAULT_LOCALE]: "https://example.com/guide" },
    indexable: true,
    includeInSitemap: true,
    indexReasons: [],
    sitemapReasons: [],
    robots: { index: true, follow: true },
    social: {
      title: "Guide social title",
      description: "Guide social description",
      url: "https://example.com/guide",
      image: { url: "https://example.com/guide.png", alt: "Guide cover", width: 1200, height: 630 },
    },
    openGraph: {
      type: "article",
      siteName: "Example",
      locale: DEFAULT_LOCALE,
      localeAlternates: [],
      publishedAt: "2026-01-01T00:00:00.000Z",
      modifiedAt: "2026-01-02T00:00:00.000Z",
    },
    twitterCreator: "@example",
    issues: [],
    ...overrides,
  };
}

describe("page metadata output", () => {
  test("maps complete article, social image and crawler policy objects", () => {
    const seo = resolution({ robots: { index: false, follow: true } });
    const metadata = buildPageMetadata({ seo });

    expect(metadata.title).toEqual({ absolute: seo.documentTitle });
    expect(metadata.openGraph).toEqual({
      type: "article",
      title: seo.social.title,
      description: seo.social.description,
      siteName: seo.openGraph.siteName,
      url: seo.social.url,
      locale: seo.openGraph.locale,
      alternateLocale: [],
      images: [seo.social.image],
      publishedTime: seo.openGraph.publishedAt,
      modifiedTime: seo.openGraph.modifiedAt,
    });
    expect(metadata.twitter).toMatchObject({
      card: "summary_large_image", creator: seo.twitterCreator, images: [seo.social.image],
    });
    expect(metadata.robots).toMatchObject({
      index: false, follow: true, googleBot: { index: false, follow: true },
    });
  });

  test("clears inherited links and descriptions in the actual Vinext head renderer", () => {
    const seo = resolution({
      canonical: undefined,
      languages: {},
      description: undefined,
      robots: { index: false, follow: true },
      social: { title: "Unavailable" },
      openGraph: { type: "website", siteName: "Example", locale: DEFAULT_LOCALE, localeAlternates: [] },
    });
    const metadata = mergeMetadata([
      {
        title: { default: "Example", template: "%s | Example" },
        description: "Home description",
        alternates: { canonical: "https://example.com/", languages: { home: "https://example.com/" } },
        openGraph: { url: "https://example.com/", images: ["https://example.com/home.png"] },
        twitter: { card: "summary_large_image", images: ["https://example.com/home.png"] },
        robots: { index: true, googleBot: { index: true } },
      },
      buildPageMetadata({ seo }),
    ]);
    const html = renderMetadataToHtml(metadata);

    expect(html).toContain(`<title>${seo.documentTitle}</title>`);
    expect(html).not.toContain(`${seo.documentTitle} | Example`);
    expect(html).not.toContain('rel="canonical"');
    expect(html).not.toContain('rel="alternate"');
    expect(html).not.toContain("https://example.com/");
    expect(html).not.toContain("Home description");
    expect(html).toContain('name="robots" content="noindex, follow"');
    expect(html).toContain('name="googlebot" content="noindex, follow');
    expect(metadata.twitter).toMatchObject({ card: "summary", images: [] });
  });

  test("only advertises Markdown when the resolved capability exists", () => {
    const seo = resolution({
      markdownAlternate: { url: "https://example.com/guide.md", contentType: "text/markdown" },
    });

    expect(buildPageMetadata({ seo }).alternates?.types).toEqual({
      [seo.markdownAlternate!.contentType]: seo.markdownAlternate!.url,
    });
    expect(buildPageMetadata({ seo: resolution() }).alternates?.types).toEqual({});
  });

  test("omits unknown article dates without inventing a timestamp", () => {
    const seo = resolution({
      openGraph: { type: "article", siteName: "Example", locale: DEFAULT_LOCALE, localeAlternates: [] },
    });
    const graph = buildPageMetadata({ seo }).openGraph;

    expect(graph).not.toHaveProperty("publishedTime");
    expect(graph).not.toHaveProperty("modifiedTime");
  });

  test("uses the real leaf file image and Twitter card after native metadata merging", async () => {
    const root = {
      metadataBase: new URL("https://example.com"),
      openGraph: { images: ["https://example.com/home.png"] },
      twitter: { images: ["https://example.com/home.png"] },
    };
    const routeSegments = ["[locale]", "(marketing)", "blog", "[slug]"];
    const seo = resolution({ social: { title: "Guide", url: "https://example.com/blog/guide" } });
    const leaf = buildPageMetadata({ seo });
    const metadataSources = [{ routeSegments: [], metadata: root }, { routeSegments, metadata: leaf }];
    const merged = mergeMetadataEntries(metadataSources.map(({ metadata }, index) => ({ metadata, isPage: index === 1 })));
    const fileMetadata = await applyFileBasedMetadata(merged, "/blog/guide", { locale: DEFAULT_LOCALE, slug: "guide" }, [
      {
        type: "opengraph-image", isDynamic: false, filePath: "root/opengraph-image.png", routePrefix: "/",
        routeSegments: [], servedUrl: "/opengraph-image.png", contentType: "image/png",
        headData: { kind: "openGraph", href: "/root-card.png" },
      },
      {
        type: "opengraph-image", isDynamic: true, filePath: "blog/[slug]/opengraph-image.tsx", routePrefix: "/blog/[slug]",
        routeSegments, servedUrl: "/[locale]/blog/[slug]/opengraph-image", contentType: "image/png",
        module: { size: { width: 1200, height: 630 }, alt: "Guide card", contentType: "image/png" },
      },
    ], { routeSegments, metadataSources });
    const resolved = postProcessMetadata(fileMetadata ?? {});
    const html = renderMetadataToHtml(resolved);

    expect(leaf.openGraph).not.toHaveProperty("images");
    expect(leaf.twitter).not.toHaveProperty("images");
    const imageUrl = new URL(`/${DEFAULT_LOCALE}/blog/guide/opengraph-image`, root.metadataBase).href;
    expect(html).toContain(`property="og:image" content="${imageUrl}"`);
    expect(html).toContain('name="twitter:card" content="summary_large_image"');
    expect(html).toContain(`name="twitter:image" content="${imageUrl}"`);
    expect(html).not.toContain("home.png");
    expect(html).not.toContain("root-card.png");
  });

  test("suppresses file images on an error page", async () => {
    const seo = resolution({ canonical: undefined, social: { title: "Unavailable" } });
    const metadata = buildPageMetadata({ seo });
    const withFile = await applyFileBasedMetadata(metadata, "/guide", {}, [{
      type: "opengraph-image", isDynamic: false, filePath: "opengraph-image.png", routePrefix: "/",
      servedUrl: "/opengraph-image.png", contentType: "image/png",
      headData: { kind: "openGraph", href: "/home.png" },
    }]);
    const html = renderMetadataToHtml(postProcessMetadata(withFile ?? {}));

    expect(html).not.toContain('property="og:image"');
    expect(html).not.toContain('name="twitter:image"');
    expect(html).not.toContain("home.png");
  });

  test("keeps an explicit social image ahead of the native file image", async () => {
    const seo = resolution();
    const metadata = await applyFileBasedMetadata(buildPageMetadata({ seo }), "/guide", {}, [{
      type: "opengraph-image", isDynamic: false, filePath: "opengraph-image.png", routePrefix: "/",
      servedUrl: "/opengraph-image.png", contentType: "image/png",
      headData: { kind: "openGraph", href: "/generated.png" },
    }]);
    const html = renderMetadataToHtml(postProcessMetadata(metadata ?? {}));

    expect(html).toContain(`property="og:image" content="${seo.social.image!.url}"`);
    expect(html).not.toContain("generated.png");
  });
});
