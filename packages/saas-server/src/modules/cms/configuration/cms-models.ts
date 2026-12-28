import type { z } from "@xsaas/saas-server/contracts/validation.ts";

export type DefineCmsCollection<TFieldsSchema extends z.ZodType = z.ZodType> = {
  slug: string;
  labels: {
    singular: string;
    plural: string;
  };
  description?: string;
  fieldsSchema?: TFieldsSchema;
  previewUrl?: (slug: string) => string;
  navigationKey?: string;
  enableSearch?: boolean;
};

export type DefineCmsNavigationSite = {
  label: string;
  collectionSlug: string;
  basePath: string;
  description?: string;
};

export type DefineCmsConfig = {
  collections: Record<string, DefineCmsCollection>;
  navigations: Record<string, DefineCmsNavigationSite>;
};
