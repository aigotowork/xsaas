import { type DefineCmsCollection, type DefineCmsNavigationSite, type DefineCmsConfig } from "@xsaas/saas-server/modules/cms/configuration/cms-models.ts";
import { DOCS_BASE_PATH, DOCS_SLUG } from "@xsaas/saas-server/modules/cms/navigation/docs-config.ts";
import { maxString, z } from "@xsaas/saas-server/contracts/validation.ts";

const blogFieldsSchema = z.object({
  excerpt: (maxString(200)).optional(),
});

const blogCollection = {
  slug: "blog",
  labels: {
    singular: "Blog",
    plural: "Blogs",
  },
  description:
    "Articles and updates from the team: product news, engineering notes, and guides published on the marketing site.",
  fieldsSchema: blogFieldsSchema,
  previewUrl: (slug: string) => `/blog/${slug}`,
} satisfies DefineCmsCollection<typeof blogFieldsSchema>;

const docsCollection = {
  slug: DOCS_SLUG,
  labels: {
    singular: "Doc",
    plural: "Docs",
  },
  description:
    "Product documentation for this application: how it works, how to run and deploy it, and how to use its features.",
  navigationKey: DOCS_SLUG,
  enableSearch: true,
} satisfies DefineCmsCollection;

const docsNavigation = {
  label: "Docs Navigation",
  description: "Manage the docs sidebar structure and canonical public URLs",
  collectionSlug: DOCS_SLUG,
  basePath: DOCS_BASE_PATH,
} satisfies DefineCmsNavigationSite;

export const cmsConfig = {
  collections: {
    blog: blogCollection,
    docs: docsCollection,
  },
  navigations: {
    [DOCS_SLUG]: docsNavigation,
  },
} satisfies DefineCmsConfig;

export type CollectionsUnion = keyof typeof cmsConfig.collections;
export type CmsNavigationKey = keyof typeof cmsConfig.navigations;

// oxlint-disable-next-line project/no-unused-module-exports -- CMS config exports are consumed by tooling and extension points.
export const collectionSlugs = Object.keys(cmsConfig.collections) as [CollectionsUnion, ...CollectionsUnion[]];

export const collectionSchema = z.enum(collectionSlugs);
export const cmsNavigationKeys = Object.keys(cmsConfig.navigations) as [
  CmsNavigationKey,
  ...CmsNavigationKey[],
];
