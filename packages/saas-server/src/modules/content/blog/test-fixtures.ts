import { DEFAULT_LOCALE, type Locale } from "@xsaas/app/config/i18n/config.ts";
import type { ContentAuthor, ContentRead, ContentTag } from "../contracts";

export const BLOG_AUTHOR: ContentAuthor = { id: "files:ada", name: "Ada", routeParam: "ada--files:ada" };
export const BLOG_TAG: ContentTag = { id: "files:react", slug: "react", label: "React" };

export function makeBlogPost({ id = "hello", locale = DEFAULT_LOCALE, sourceId = "files", publishedAt, authors = [BLOG_AUTHOR], tags = [BLOG_TAG] }: {
  id?: string; locale?: Locale; sourceId?: string; publishedAt?: string;
  authors?: readonly ContentAuthor[]; tags?: readonly ContentTag[];
} = {}): ContentRead {
  return {
    facts: {
      candidate: { source: { kind: "mdx", sourceId, recordId: id }, contentLocale: locale },
      translationGroupId: id, collection: "blog", kind: "article",
      publication: { state: "published" }, access: "public",
      route: { state: "served", key: { pathname: `/blog/${id}`, locale }, contentLocale: locale, rendition: "real" },
      title: `Post ${id}`, description: "A file article", publishedAt, contentPresence: "present", seo: {},
    },
    article: { authors, tags }, discovery: { markdown: "unsupported", search: "summary", llms: "include" },
    group: [], body: { format: "mdx", token: id }, headings: [{ id: "intro", level: 2, text: "Intro" }],
  };
}
