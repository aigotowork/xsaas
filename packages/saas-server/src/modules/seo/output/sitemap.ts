import "server-only";

import type { MetadataRoute } from "next";

import { SEO_SITEMAP_MAX_BYTES, SEO_SITEMAP_MAX_URLS } from "@xsaas/app/config/constants/seo.ts";
import type { DirectorySnapshot, SourceReadState } from "../pages/contracts";
import type { SeoContext } from "../policy/contracts";
import { resolveDirectorySeo } from "../policy/resolve";

/** @aiUsage Publish only a complete public basis, using the page metadata decisions. */
export function buildSitemapArtifact({ directory, context }: {
  directory: DirectorySnapshot;
  context: SeoContext;
}): SitemapArtifactResult {
  const failure = directorySitemapFailure({ directory, context });
  if (failure) {
    return unavailable({ directory, code: failure });
  }

  const resolutions = resolveDirectorySeo({ pages: directory.pages, context });
  const entries: SitemapEntry[] = [];
  const urls = new Set<string>();
  for (const seo of resolutions) {
    if (seo.issues.some((issue) => issue.severity === "error")) {
      return unavailable({ directory, code: "invalid-seo" });
    }
    if (!seo.includeInSitemap) {
      continue;
    }
    if (!seo.canonical || urls.has(seo.canonical)) {
      return unavailable({ directory, code: "invalid-seo" });
    }
    urls.add(seo.canonical);
    entries.push(buildSitemapEntry({ url: seo.canonical, lastModified: seo.lastModified, languages: seo.languages }));
    if (entries.length > SEO_SITEMAP_MAX_URLS) {
      return unavailable({ directory, code: "sitemap-capacity-exceeded" });
    }
  }

  entries.sort((a, b) => a.url < b.url ? -1 : a.url > b.url ? 1 : 0);
  const byteLength = sitemapXmlByteLength(entries);
  if (byteLength > SEO_SITEMAP_MAX_BYTES) {
    return unavailable({ directory, code: "sitemap-capacity-exceeded" });
  }
  return {
    state: "ready", generatedAt: context.evaluatedAt,
    configurationRevision: directory.configurationRevision, contentRelease: directory.contentRelease,
    entries, urlCount: entries.length, byteLength,
  };
}

function buildSitemapEntry({ url, lastModified, languages }: {
  url: string; lastModified?: string; languages: Readonly<Record<string, string>>;
}): SitemapEntry {
  return {
    url,
    ...(lastModified ? { lastModified } : {}),
    ...(Object.keys(languages).length > 0 ? { alternates: { languages: { ...languages } } } : {}),
  };
}

function directorySitemapFailure({ directory, context }: { directory: DirectorySnapshot; context: SeoContext }): "invalid-seo" | "directory-incomplete" | "directory-conflicted" | undefined {
  if (directory.audience !== "public") {
    return "invalid-seo";
  }
  if (directory.completeness === "incomplete" || directory.diagnostics.length > 0
    || directory.sources.some((source) => source.state === "failed" || source.state === "configuration-error")) {
    return "directory-incomplete";
  }
  if (directory.completeness === "conflicted" || directory.conflicts.length > 0 || context.conflictedKeys.length > 0) {
    return "directory-conflicted";
  }
  return undefined;
}

// Vinext 1.3 metadata-routes.sitemapToXml has no public export. Count its emitted subset;
// the serializer parity test pins whitespace, namespaces, escaping and UTF-8 on upgrades.
function sitemapXmlByteLength(entries: readonly SitemapEntry[]): number {
  const encoder = new TextEncoder();
  let bytes = encoder.encode('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"').byteLength;
  if (entries.some((entry) => entry.alternates)) {
    bytes += ' xmlns:xhtml="http://www.w3.org/1999/xhtml"'.length;
  }
  bytes += ">\n</urlset>\n".length;

  for (const entry of entries) {
    bytes += "<url>\n<loc></loc>\n</url>\n".length + escapedXmlByteLength({ value: entry.url, encoder });
    for (const [language, url] of Object.entries(entry.alternates?.languages ?? {})) {
      bytes += '<xhtml:link rel="alternate" hreflang="" href="" />\n'.length
        + escapedXmlByteLength({ value: language, encoder }) + escapedXmlByteLength({ value: url, encoder });
    }
    if (entry.lastModified) {
      const date = entry.lastModified instanceof Date ? entry.lastModified.toISOString() : entry.lastModified;
      bytes += "<lastmod></lastmod>\n".length + encoder.encode(date).byteLength;
    }
  }
  return bytes;
}

function escapedXmlByteLength({ value, encoder }: { value: string; encoder: TextEncoder }): number {
  // Each XML special character occupies one UTF-8 byte before entity expansion.
  let bytes = encoder.encode(value).byteLength;
  for (const character of value) {
    if (character === "&") {
      bytes += "&amp;".length - 1;
    } else if (character === "<" || character === ">") {
      bytes += "&lt;".length - 1;
    } else if (character === '"' || character === "'") {
      bytes += "&quot;".length - 1;
    }
  }
  return bytes;
}

function unavailable({ directory, code }: {
  directory: DirectorySnapshot;
  code: SitemapUnavailableCode;
}): SitemapArtifactResult {
  return {
    state: "unavailable", code,
    retryable: code === "directory-incomplete"
      && (directory.diagnostics.some((diagnostic) => diagnostic.code === "directory.deadline_exceeded")
        || directory.sources.some((source) => source.state === "failed"
          && (source.failureCode === "unavailable" || source.failureCode === "deadline-exceeded" || source.failureCode === "changed-during-read"))),
    sources: directory.sources,
  };
}

type SitemapUnavailableCode = "directory-incomplete" | "directory-conflicted" | "invalid-seo" | "sitemap-capacity-exceeded";

interface SitemapEntry extends Pick<MetadataRoute.Sitemap[number], "url" | "lastModified"> {
  alternates?: { languages: Record<string, string> };
}

type SitemapArtifactResult =
  | {
    state: "ready";
    generatedAt: string;
    configurationRevision: string;
    contentRelease: string;
    entries: SitemapEntry[];
    urlCount: number;
    byteLength: number;
  }
  | {
    state: "unavailable";
    code: SitemapUnavailableCode;
    retryable: boolean;
    sources: readonly SourceReadState[];
  };
