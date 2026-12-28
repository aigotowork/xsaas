import type { ContentAuthor, ContentSummary, ContentTag } from "../contracts";
import { candidateRefKey } from "@xsaas/saas-server/modules/seo/identity/index.ts";
import { parseAuthorIdFromRouteParam } from "@xsaas/saas-server/modules/content/blog/author-route.ts";

export function sortBlogPosts(posts: readonly ContentSummary[]): ContentSummary[] {
  return posts.toSorted((a, b) => (b.facts.publishedAt ? Date.parse(b.facts.publishedAt) : -Infinity) - (a.facts.publishedAt ? Date.parse(a.facts.publishedAt) : -Infinity)
    || candidateRefKey(a.facts.candidate).localeCompare(candidateRefKey(b.facts.candidate)));
}

export function selectBlogAuthors(posts: readonly ContentSummary[]): BlogAuthor[] {
  const authors = new Map<string, BlogAuthor>();
  for (const post of posts) {
    const seen = new Set<string>();
    for (const author of post.article?.authors ?? []) {
      if (seen.has(author.id)) {
        continue;
      }
      seen.add(author.id);
      const current = authors.get(author.id);
      authors.set(author.id, { ...author, postCount: (current?.postCount ?? 0) + 1 });
    }
  }
  return Array.from(authors.values()).sort((a, b) => b.postCount - a.postCount || a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
}

export function selectBlogTags(posts: readonly ContentSummary[]): BlogTag[] {
  const tags = new Map<string, BlogTag>();
  for (const post of posts) {
    const seen = new Set<string>();
    for (const tag of post.article?.tags ?? []) {
      const current = tags.get(tag.slug);
      if (current && current.id !== tag.id) {
        throw new Error(`Blog tag route conflict: ${tag.slug}`);
      }
      if (seen.has(tag.id)) {
        continue;
      }
      seen.add(tag.id);
      tags.set(tag.slug, { ...tag, entryCount: (current?.entryCount ?? 0) + 1 });
    }
  }
  return Array.from(tags.values()).sort((a, b) => b.entryCount - a.entryCount || a.label.localeCompare(b.label) || a.id.localeCompare(b.id));
}

export function selectBlogFacet({ posts, facet }: { posts: readonly ContentSummary[]; facet: BlogFacet }): BlogFacetResult | null {
  if (facet.type === "tag") {
    const tag = selectBlogTags(posts).find((item) => item.slug === facet.slug);
    return tag ? { kind: "tag", tag, posts: posts.filter((post) => post.article?.tags.some((item) => item.id === tag.id)) } : null;
  }
  const id = parseAuthorIdFromRouteParam(facet.routeParam);
  const author = selectBlogAuthors(posts).find((item) => item.routeParam === facet.routeParam || item.id === id);
  return author ? { kind: "author", author, posts: posts.filter((post) => post.article?.authors.some((item) => item.id === author.id)) } : null;
}

export function blogPostPath(post: ContentSummary): string {
  if (post.facts.route.state !== "served") {
    throw new Error("Blog post has no served route");
  }
  return post.facts.route.key.pathname;
}

export interface BlogAuthor extends ContentAuthor {
  postCount: number;
}

export interface BlogTag extends ContentTag {
  entryCount: number;
}

type BlogFacet = { type: "tag"; slug: string } | { type: "author"; routeParam: string };

type BlogFacetResult =
  | { kind: "tag"; tag: BlogTag; posts: readonly ContentSummary[] }
  | { kind: "author"; author: BlogAuthor; posts: readonly ContentSummary[] };
