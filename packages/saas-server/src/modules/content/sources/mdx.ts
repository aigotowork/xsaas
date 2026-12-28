import "server-only";

import { getAuthorRouteParam } from "@xsaas/saas-server/modules/content/blog/author-route.ts";
import { isContentPathAllowed } from "../configuration";
import type { ContentSourceConfig, ContentSummary } from "../contracts";
import type { FileContentEntry, FileContentManifest } from "../file-types";
import type { PageFacts } from "@xsaas/saas-server/modules/seo/pages/contracts.ts";

export function fileContentSummary({ entry, source, manifest }: { entry: FileContentEntry; source: ContentSourceConfig; manifest: FileContentManifest }): ContentSummary {
  const { frontmatter: value } = entry;
  const pathname = entry.collection === "blog" ? `/blog/${entry.slug}` : `${source.mount ?? "/docs"}/${entry.slug}`;
  const registry = manifest.registries[source.id];
  const authors = value.authors.flatMap((id) => {
    const author = registry?.authors.find((item) => item.id === id);
    if (!author) {
      return [];
    }
    const identity = { id: `${source.id}:${id}`, firstName: author.name };
    return [{ id: identity.id, name: author.name, routeParam: getAuthorRouteParam(identity), avatar: author.avatar }];
  });
  const tags = value.tags.flatMap((id) => {
    const tag = registry?.tags.find((item) => item.id === id);
    return tag ? [{ id: `${source.id}:${tag.id}`, slug: tag.slug, label: tag.label, description: tag.description }] : [];
  });
  return {
    facts: {
      candidate: { source: { kind: "mdx", sourceId: source.id, recordId: entry.id }, contentLocale: entry.locale },
      translationGroupId: JSON.stringify([source.id, entry.collection, entry.id]),
      collection: entry.collection,
      kind: entry.collection === "blog" ? "article" : "docs-article",
      publication: { state: value.status }, access: "public",
      route: value.status === "published" && isContentPathAllowed({ collection: entry.collection, source, pathname })
        ? { state: "served", key: { pathname, locale: entry.locale }, contentLocale: entry.locale, rendition: "real" }
        : { state: "unmapped" },
      title: value.title, description: value.description, image: value.cover,
      publishedAt: value.publishedAt,
      modified: value.modifiedAt ? { at: value.modifiedAt, basis: "reviewed-date" } : undefined,
      contentPresence: entry.contentPresence,
      markdown: value.discovery.markdown === "complete" ? { pathname: `${pathname}.md` } : undefined,
      seo: value.seo,
    },
    article: entry.collection === "blog" ? { authors, tags } : undefined,
    discovery: value.discovery,
  };
}

export function fileContentAliasFacts({ entry, source, manifest }: { entry: FileContentEntry; source: ContentSourceConfig; manifest: FileContentManifest }): PageFacts[] {
  if (entry.frontmatter.status !== "published") {
    return [];
  }
  const summary = fileContentSummary({ entry, source, manifest });
  if (summary.facts.route.state !== "served") {
    return [];
  }
  const target = summary.facts.route.key;
  return entry.frontmatter.aliases.map((alias) => ({
    ...summary.facts,
    candidate: { ...summary.facts.candidate, source: { ...summary.facts.candidate.source, recordId: `alias:${alias.id}` } },
    translationGroupId: JSON.stringify([source.id, entry.collection, "alias", alias.id]),
    route: { state: "redirect", key: { locale: entry.locale, pathname: entry.collection === "blog" ? `/blog/${alias.slug}` : `${source.mount ?? "/docs"}/${alias.slug}` }, target, status: 308 },
    markdown: undefined,
  }));
}

