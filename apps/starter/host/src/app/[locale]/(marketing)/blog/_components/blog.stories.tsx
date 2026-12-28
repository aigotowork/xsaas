/** @aiPurpose Document source-neutral article cards, tag overflow and localized collection navigation. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, within } from "storybook/test";
import { DEFAULT_LOCALE, isKnownLocale } from "@xsaas/app/config/i18n/config.ts";
import { getPathname } from "@xsaas/saas-vinext/i18n/navigation.ts";
import type { ContentSummary } from "@xsaas/saas-server/modules/content/index.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { blogListPageMessages, clientPaginationMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { BlogCard } from "./blog-card";
import { BlogListView } from "./blog-list-view";
import { BlogBackLink } from "./blog-back-link";
import { BlogEmptyState } from "./blog-empty-state";
import { BlogPaginationServer } from "./blog-pagination-server";
import { CmsEntryTags } from "./cms-entry-tags";

const post: ContentSummary = {
  facts: {
    candidate: { source: { kind: "mdx", sourceId: "guides", recordId: "reading" }, contentLocale: DEFAULT_LOCALE },
    translationGroupId: "reading", collection: "blog", kind: "article",
    publication: { state: "published" }, access: "public", contentPresence: "present",
    route: { state: "served", key: { pathname: "/blog/reading", locale: DEFAULT_LOCALE }, contentLocale: DEFAULT_LOCALE, rendition: "real" },
    title: "Reading a source-neutral article", description: "A long article summary that wraps naturally on a narrow screen without hiding its author or navigation.",
    publishedAt: "2026-01-15T12:00:00Z", seo: {},
  },
  article: {
    authors: [{ id: "author-ada", name: "Ada Reader", routeParam: "ada" }],
    tags: ["Guides", "Content", "Accessibility", "Navigation"].map((label) => ({ id: label, slug: label.toLowerCase(), label })),
  },
  discovery: { markdown: "unsupported", search: "summary", llms: "include" },
};
const messages = await getMessages({ locale: DEFAULT_LOCALE, module: blogListPageMessages });
const paginationMessages = await getMessages({ locale: DEFAULT_LOCALE, module: clientPaginationMessages });

const meta = {
  title: "Public site/Blog/Reading",
  component: BlogCard,
  subcomponents: { BlogListView, BlogBackLink, BlogEmptyState, BlogPaginationServer, CmsEntryTags },
  args: { entry: post, locale: DEFAULT_LOCALE },
  parameters: { docs: { description: { component: "Real async cards and pagination use explicit locale catalogs without CMS or database access. Fixtures cover author/date/tag presence, sparse articles, empty collections and pagination boundaries. Link targets are checked without leaving the preview; listing reads and JSON-LD remain application integration concerns." } } },
  decorators: [(Story) => <div className="mx-auto max-w-4xl p-6"><Story /></div>],
} satisfies Meta<typeof BlogCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Article: Story = {
  async play({ canvasElement }) {
    const canvas = within(canvasElement);
    await expect(await canvas.findByRole("heading", { name: post.facts.title })).toBeVisible();
    await expect(canvas.getByText("Ada Reader")).toBeVisible();
    await expect(canvas.getByText("+1")).toBeVisible();
  },
};

export const PublishedCollection: Story = {
  render: () => <BlogListView posts={[post]} page={1} totalPages={2} locale={DEFAULT_LOCALE} messages={messages} />,
};

export const EmptyListing: Story = {
  render: () => <BlogListView posts={[]} page={1} totalPages={1} locale={DEFAULT_LOCALE} messages={messages} />,
  async play({ canvasElement }) {
    const canvas = within(canvasElement);
    await expect(canvas.getByText(messages.empty())).toBeVisible();
    await expect(canvas.queryByRole("navigation")).not.toBeInTheDocument();
  },
};

export const WithoutOptionalMetadata: Story = {
  args: { entry: { ...post, article: undefined, facts: { ...post.facts, description: undefined, publishedAt: undefined } } },
  async play({ canvasElement }) {
    const canvas = within(canvasElement);
    await expect(await canvas.findByRole("heading", { name: post.facts.title })).toBeVisible();
    await expect(canvas.queryByText("Ada Reader")).not.toBeInTheDocument();
  },
};

export const EmptyCollection: Story = {
  render: () => <div className="flex flex-col gap-6"><BlogBackLink href="/blog" label="Back to articles" /><BlogEmptyState message="No published articles match this collection." /></div>,
};

export const LinkedTagsAndOverflow: Story = {
  render: () => <div className="flex flex-wrap gap-2"><CmsEntryTags tags={post.article?.tags} maxTags={2} linkHref={(tag) => `/blog/tags/${tag.slug}`} /></div>,
  async play({ canvasElement }) {
    const canvas = within(canvasElement);
    await expect(canvas.getAllByRole("link")).toHaveLength(2);
    await expect(canvas.getByText("+2")).toBeVisible();
  },
};

export const MiddlePage: Story = {
  render: (_, { globals }) => <BlogPaginationServer pathname="/blog" currentPage={5} totalPages={12} locale={isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE} />,
  async play({ canvasElement, globals }) {
    const locale = isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE;
    const canvas = within(canvasElement);
    const current = await canvas.findByRole("link", { name: "5" });
    await expect(current).toHaveAttribute("aria-current", "page");
    await expect(canvas.getByRole("link", { name: "6" })).toHaveAttribute("href", getPathname({ href: "/blog/6", locale }));
  },
};

export const FirstPage: Story = {
  render: () => <BlogPaginationServer pathname="/blog" currentPage={1} totalPages={3} locale={DEFAULT_LOCALE} />,
  async play({ canvasElement }) {
    const navigation = await within(canvasElement).findByRole("navigation");
    const previous = within(navigation).getByRole("link", { name: paginationMessages.previousAria() });
    await expect(previous).toHaveAttribute("aria-disabled", "true");
    await expect(previous).not.toHaveAttribute("href");
    await expect(previous).toHaveAttribute("tabindex", "-1");
    await expect(within(navigation).getByRole("link", { name: paginationMessages.nextAria() })).toHaveAttribute("href", getPathname({ href: "/blog/2", locale: DEFAULT_LOCALE }));
  },
};

export const LastPage: Story = {
  render: () => <BlogPaginationServer pathname="/blog" currentPage={3} totalPages={3} locale={DEFAULT_LOCALE} />,
  async play({ canvasElement }) {
    const navigation = await within(canvasElement).findByRole("navigation");
    const next = within(navigation).getByRole("link", { name: paginationMessages.nextAria() });
    await expect(next).toHaveAttribute("aria-disabled", "true");
    await expect(next).not.toHaveAttribute("href");
    await expect(next).toHaveAttribute("tabindex", "-1");
    await expect(within(navigation).getByRole("link", { name: paginationMessages.previousAria() })).toHaveAttribute("href", getPathname({ href: "/blog/2", locale: DEFAULT_LOCALE }));
  },
};

export const SinglePage: Story = {
  render: () => <BlogPaginationServer pathname="/blog" currentPage={1} totalPages={1} locale={DEFAULT_LOCALE} />,
  async play({ canvasElement }) {
    await expect(within(canvasElement).queryByRole("navigation")).not.toBeInTheDocument();
  },
};

export const SpanishDark: Story = { globals: { locale: "es", theme: "dark" }, args: { locale: "es" } };
