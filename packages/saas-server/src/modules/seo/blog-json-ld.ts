
import { blogAuthorDetailMessages, blogAuthorsMessages, blogTagDetailmetaMessages, blogTagsMessages, blogTagsmetaMessages, breadcrumbMessages, blogListPagemetaMessages } from "@xsaas/app/generated/i18n/messages.ts";


import "server-only";

import { BLOG_POSTS_PER_PAGE, SITE_URL } from "@xsaas/app/config/constants.ts";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { CMS_TAGS_PAGE_PATH, getBlogCollectionPagePath, getBlogPagePath } from "@xsaas/saas-server/modules/content/blog-routing.ts";
import type { ContentAuthor, ContentRead, ContentSummary, ContentTag } from "@xsaas/saas-server/modules/content/contracts.ts";
import { blogPostPath } from "@xsaas/saas-server/modules/content/blog/index.ts";
import { absoluteLocalizedUrl } from "@xsaas/i18n/absolute-localized-url.ts";
import { buildPageGraph, ORGANIZATION_SCHEMA_ID, pageSchemaId, schemaId, WEBSITE_SCHEMA_ID, type JsonLdNode } from "./json-ld";

const BLOG_PATHNAME = "/blog";
const BLOG_AUTHORS_PATHNAME = "/blog/authors";

function graphContentDates(post: ContentSummary): { publishedDate?: Date; modifiedDate?: Date } {
  const publishedDate = post.facts.publishedAt ? new Date(post.facts.publishedAt) : undefined;
  const modifiedDate = post.facts.modified ? new Date(post.facts.modified.at) : undefined;
  return {
    publishedDate: publishedDate && Number.isFinite(publishedDate.getTime()) ? publishedDate : undefined,
    modifiedDate: modifiedDate && Number.isFinite(modifiedDate.getTime()) ? modifiedDate : undefined,
  };
}

function tagPathname(slug: string): string {
  return `${CMS_TAGS_PAGE_PATH}/${slug}`;
}

function authorPathname(routeParam: string): string {
  return `${BLOG_AUTHORS_PATHNAME}/${routeParam}`;
}

/** CMS media paths are site-relative; structured data wants them absolute. */
// An OAuth avatar is already absolute. A relative path joins SITE_URL as a string, like
// `absoluteLocalizedUrl`, so a SITE_URL base path survives.
function absoluteAssetUrl(path: string): string {
  return URL.canParse(path) ? path : `${SITE_URL}${path}`;
}

interface BlogTranslators {
  blog: string;
  authors: string;
  tags: string;
}

// The labels every blog graph needs regardless of which page it is for.
async function getBlogLabels(locale: Locale): Promise<BlogTranslators> {
  const [tCrumb, tAuthors, tTags] = await Promise.all([
    getMessages({ locale, module: breadcrumbMessages }),
    getMessages({ locale, module: blogAuthorsMessages }),
    getMessages({ locale, module: blogTagsMessages }),
  ]);

  return {
    blog: tCrumb.blog(),
    authors: tAuthors.title(),
    tags: tTags.title(),
  };
}

interface ResolvedEntity {
  id: string;
  url: string;
  node: JsonLdNode;
}

function authorPerson({
  author,
  locale,
}: {
  author: ContentAuthor;
  locale: Locale;
}): ResolvedEntity & { name: string } {
  const pathname = authorPathname(author.routeParam);
  const url = absoluteLocalizedUrl({ pathname, locale });
  // The same `@id` the author's own profile page publishes, so one writer resolves as one entity
  // across every post instead of a fresh anonymous person per article.
  const id = schemaId({ kind: "person", pathname, locale });
  const name = author.name;

  return {
    id,
    url,
    name,
    node: {
      "@type": "Person",
      "@id": id,
      name,
      url,
      ...(author.avatar && { image: absoluteAssetUrl(author.avatar) }),
    },
  };
}

function tagTerm({ tag, locale }: { tag: ContentTag; locale: Locale }): ResolvedEntity {
  const pathname = tagPathname(tag.slug);
  const url = absoluteLocalizedUrl({ pathname, locale });
  const id = schemaId({ kind: "term", pathname, locale });

  return {
    id,
    url,
    node: {
      "@type": "DefinedTerm",
      "@id": id,
      name: tag.label,
      url,
      ...(tag.description && { description: tag.description }),
    },
  };
}

// The listing shape of one post: enough for a crawler to recognise it, bound by `@id` to the node
// the post's own page publishes so the two merge instead of competing.
function postSummaryNode({
  post,
  locale,
}: {
  post: ContentSummary;
  locale: Locale;
}): ResolvedEntity {
  const pathname = blogPostPath(post);
  const url = absoluteLocalizedUrl({ pathname, locale });
  const id = schemaId({ kind: "article", pathname, locale });
  const { publishedDate, modifiedDate } = graphContentDates(post);

  return {
    id,
    url,
    node: {
      "@type": "BlogPosting",
      "@id": id,
      url,
      headline: post.facts.title,
      ...(publishedDate && { datePublished: publishedDate.toISOString() }),
      ...(modifiedDate && { dateModified: modifiedDate.toISOString() }),
      ...(post.facts.image?.url && { image: absoluteAssetUrl(post.facts.image?.url) }),
      ...(post.article && post.article.authors.length > 0 && {
        author: post.article.authors.map((author) => authorPerson({ author, locale }).node),
      }),
    },
  };
}

/** Build every article entity from the same facts used for metadata and the body. */
export async function buildBlogPostGraph({ post }: { post: ContentRead }) {
  const displayLocale = post.facts.candidate.contentLocale;
  const description = post.facts.description;
  const tags = post.article?.tags ?? [];
  const labels = await getBlogLabels(displayLocale);
  const pathname = blogPostPath(post);
  const url = absoluteLocalizedUrl({ pathname, locale: displayLocale });
  const articleId = schemaId({ kind: "article", pathname, locale: displayLocale });
  const { publishedDate, modifiedDate } = graphContentDates(post);
  const terms = tags.map((tag) => tagTerm({ tag, locale: displayLocale }));

  const blogPosting: JsonLdNode = {
    "@type": "BlogPosting",
    "@id": articleId,
    headline: post.facts.title,
    // A fallback render serves the default-locale body under a non-default prefix, so advertise
    // the body's real language, not the URL's.
    inLanguage: displayLocale,
    description,
    url,
    ...(publishedDate && { datePublished: publishedDate.toISOString() }),
    ...(modifiedDate && { dateModified: modifiedDate.toISOString() }),
    // Binds the article to the page and the site, so a crawler resolves one entity per URL
    // instead of an anonymous article floating beside an anonymous page.
    mainEntityOfPage: { "@id": pageSchemaId(url) },
    isPartOf: { "@id": WEBSITE_SCHEMA_ID },
    publisher: { "@id": ORGANIZATION_SCHEMA_ID },
    ...(post.facts.image?.url && { image: absoluteAssetUrl(post.facts.image?.url) }),
    ...(post.article && post.article.authors.length > 0 && {
      author: post.article.authors.map((author) => authorPerson({ author, locale: displayLocale }).node),
    }),
    ...(terms.length > 0 && {
      keywords: tags.map((tag) => tag.label).join(", "),
      // Points at the same terms the tag pages define, so the subject of a post is the entity a
      // reader can browse rather than an anonymous label.
      about: terms.map((term) => ({ "@id": term.id })),
    }),
  };

  return buildPageGraph({
    locale: displayLocale,
    pathname,
    name: post.facts.title,
    description,
    datePublished: publishedDate,
    dateModified: modifiedDate,
    ...(post.facts.image?.url && { primaryImageUrl: absoluteAssetUrl(post.facts.image?.url) }),
    trail: [{ pathname: BLOG_PATHNAME, name: labels.blog }],
    mainEntity: { "@id": articleId },
    nodes: [blogPosting, ...terms.map((term) => term.node)],
  });
}

interface BlogListGraphOptions {
  locale: Locale;
  /** 1-based page of the paginated listing. */
  page: number;
  posts: readonly ContentSummary[];
}

/** The graph the paginated blog index emits: a `Blog` of its posts, plus their reading order. */
export async function buildBlogListGraph({ locale, page, posts }: BlogListGraphOptions) {
  const t = await getMessages({ locale, module: blogListPagemetaMessages });
  const pathname = getBlogPagePath({ page });
  const blogId = schemaId({ kind: "blog", pathname, locale });
  const itemListId = schemaId({ kind: "itemList", pathname, locale });

  // One pass, two projections. `Blog.blogPost` describes each post and `ItemList` orders them;
  // mapping the same array twice is exactly how the two used to drift apart.
  const entries = posts.map((post, index) => {
    const summary = postSummaryNode({ post, locale });
    const listItem: JsonLdNode = {
      "@type": "ListItem",
      // Collection-global, unlike `numberOfItems` below: it is what says this is page N of a series.
      position: (page - 1) * BLOG_POSTS_PER_PAGE + index + 1,
      url: summary.url,
      name: post.facts.title,
    };

    return { post: summary.node, listItem };
  });

  const blog: JsonLdNode = {
    "@type": "Blog",
    "@id": blogId,
    name: t.title(),
    inLanguage: locale,
    description: t.description(),
    publisher: { "@id": ORGANIZATION_SCHEMA_ID },
    ...(entries.length > 0 && { blogPost: entries.map((entry) => entry.post) }),
  };

  // Reading order, which `Blog.blogPost` does not convey.
  const itemList: JsonLdNode = {
    "@type": "ItemList",
    "@id": itemListId,
    itemListOrder: "https://schema.org/ItemListOrderDescending",
    // Page-local, unlike `position` above.
    numberOfItems: entries.length,
    itemListElement: entries.map((entry) => entry.listItem),
  };

  return buildPageGraph({
    locale,
    pathname,
    name: page === 1 ? t.title() : t.titleWithPage( { page }),
    description: t.description(),
    pageTypes: ["CollectionPage"],
    // Both, when there is a list: the page is the blog, and it is this ordered slice of it.
    mainEntity:
      entries.length > 0 ? [{ "@id": blogId }, { "@id": itemListId }] : { "@id": blogId },
    nodes: entries.length > 0 ? [blog, itemList] : [blog],
  });
}

/**
 * `ProfilePage` is Google's type for a page about one person; `mainEntity` names them. No `email`.
 */
export async function buildBlogAuthorGraph({
  locale,
  author,
  page = 1,
}: {
  locale: Locale;
  author: ContentAuthor;
  page?: number;
}) {
  const [tDetail, labels] = await Promise.all([
    getMessages({ locale, module: blogAuthorDetailMessages }),
    getBlogLabels(locale),
  ]);
  const person = authorPerson({ author, locale });

  return buildPageGraph({
    locale,
    pathname: getBlogCollectionPagePath({ pathname: authorPathname(author.routeParam), page }),
    name: person.name,
    description: tDetail.meta.description( { name: person.name }),
    pageTypes: ["ProfilePage"],
    trail: [
      { pathname: BLOG_PATHNAME, name: labels.blog },
      { pathname: BLOG_AUTHORS_PATHNAME, name: labels.authors },
    ],
    ...(author.avatar && { primaryImageUrl: absoluteAssetUrl(author.avatar) }),
    mainEntity: { "@id": person.id },
    nodes: [{ ...person.node, worksFor: { "@id": ORGANIZATION_SCHEMA_ID } }],
  });
}

/** The graph the authors index emits: an ordered list of the people who write the blog. */
export async function buildBlogAuthorsGraph({
  locale,
  authors,
}: {
  locale: Locale;
  authors: readonly ContentAuthor[];
}) {
  const [t, labels] = await Promise.all([
    getMessages({ locale, module: blogAuthorsMessages }),
    getBlogLabels(locale),
  ]);

  return buildPageGraph({
    locale,
    pathname: BLOG_AUTHORS_PATHNAME,
    name: t.meta.title(),
    description: t.description(),
    pageTypes: ["CollectionPage"],
    trail: [{ pathname: BLOG_PATHNAME, name: labels.blog }],
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: authors.length,
      // No `email`: structured data is the easiest thing on the page for a harvester to read, and
      // an author's address is not what the listing is for.
      itemListElement: authors.map((author, index) => {
        const person = authorPerson({ author, locale });

        return {
          "@type": "ListItem",
          position: index + 1,
          url: person.url,
          item: person.node,
        };
      }),
    },
  });
}

/** The graph one tag's page emits: the term itself, and the posts it collects. */
export async function buildBlogTagGraph({
  locale,
  tag,
  posts,
  page = 1,
}: {
  locale: Locale;
  tag: ContentTag;
  posts: readonly ContentSummary[];
  page?: number;
}) {
  const [t, labels] = await Promise.all([
    getMessages({ locale, module: blogTagDetailmetaMessages }),
    getBlogLabels(locale),
  ]);
  const term = tagTerm({ tag, locale });

  return buildPageGraph({
    locale,
    pathname: getBlogCollectionPagePath({ pathname: tagPathname(tag.slug), page }),
    name: t.title( { name: tag.label }),
    description: tag.description || t.description( { name: tag.label }),
    pageTypes: ["CollectionPage"],
    trail: [
      { pathname: BLOG_PATHNAME, name: labels.blog },
      { pathname: CMS_TAGS_PAGE_PATH, name: labels.tags },
    ],
    // The tag itself is what the page is about; the post list is what it collects.
    about: { "@id": term.id },
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: posts.length,
      itemListElement: posts.map((post, index) => {
        const summary = postSummaryNode({ post, locale });

        return {
          "@type": "ListItem",
          position: (page - 1) * BLOG_POSTS_PER_PAGE + index + 1,
          url: summary.url,
          item: summary.node,
        };
      }),
    },
    nodes: [term.node],
  });
}

/** The graph the tags index emits: an ordered list of every topic the blog covers. */
export async function buildBlogTagsGraph({
  locale,
  tags,
}: {
  locale: Locale;
  tags: readonly ContentTag[];
}) {
  const [t, labels] = await Promise.all([
    getMessages({ locale, module: blogTagsmetaMessages }),
    getBlogLabels(locale),
  ]);

  return buildPageGraph({
    locale,
    pathname: CMS_TAGS_PAGE_PATH,
    name: t.title(),
    description: t.description(),
    pageTypes: ["CollectionPage"],
    trail: [{ pathname: BLOG_PATHNAME, name: labels.blog }],
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: tags.length,
      itemListElement: tags.map((tag, index) => {
        const term = tagTerm({ tag, locale });

        // `url` on the ListItem as well, so the term is reachable rather than a bare label.
        return {
          "@type": "ListItem",
          position: index + 1,
          url: term.url,
          item: term.node,
        };
      }),
    },
  });
}
