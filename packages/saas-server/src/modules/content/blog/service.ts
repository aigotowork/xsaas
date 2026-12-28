import "server-only";

import { cache } from "react";
import { notFound } from "next/navigation";
import { permanentRedirect, redirect } from "@xsaas/saas-vinext/i18n/navigation.ts";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import type { ContentService } from "../contracts";
import type { SeoPageService } from "@xsaas/saas-server/modules/seo/pages/contracts.ts";
import type { BlogReader } from "./contracts";
import { createBlogListingReader } from "./listing";
import { selectBlogAuthors, selectBlogTags, sortBlogPosts } from "./selectors";

export function createBlogReader({ content, seo }: { content: ContentService; seo: Pick<SeoPageService, "resolveContentPageSeo"> }): BlogReader {

  const readBlogCollection = cache(async (locale: Locale) => {
    const result = await content.listCollection({ collection: "blog", locale });
    if (result.kind === "disabled") {
      notFound();
    }
    if (result.kind === "failure") {
      throw new Error(`Blog content unavailable: ${result.source.sourceId}`);
    }
    const posts = sortBlogPosts(result.items);
    return { posts, authors: selectBlogAuthors(posts), tags: selectBlogTags(posts) };
  });

  async function readBlogPost({ locale, slug }: { locale: Locale; slug: string }) {
    const post = await findBlogPost({ locale, slug });
    if (!post) {
      notFound();
    }
    if (post.facts.route.state === "redirect") {
      const { target, status } = post.facts.route;
      const destination = typeof target === "string" ? { href: target, locale } : { href: target.pathname, locale: target.locale };
      if (status === 301 || status === 308) {
        permanentRedirect(destination);
      }
      redirect(destination);
    }
    return post;
  }

  async function findBlogPost({ locale, slug }: { locale: Locale; slug: string }) {
    return readBlogPostForLocale(locale)(slug);
  }

  const readBlogPostForLocale = cache((locale: Locale) => cache(async (slug: string) => {
    const result = await content.readByPath({ collection: "blog", pathname: `/blog/${slug}`, locale });
    if (result.kind === "failure" || result.kind === "conflict") {
      throw new Error("Blog content unavailable");
    }
    return result.kind === "found" ? result.value : null;
  }));

  const collection = { readCollection: readBlogCollection, readPost: readBlogPost, findPost: findBlogPost };
  return { ...collection, ...createBlogListingReader({ blog: collection, seo }) };
}
