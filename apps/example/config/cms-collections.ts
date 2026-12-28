import type { DefineCmsConfig } from "@xsaas/saas-server/modules/cms/configuration/cms-models.ts";

export const cmsConfig = { collections: {}, navigations: {} } satisfies DefineCmsConfig;
export type CollectionsUnion = keyof typeof cmsConfig.collections;
export type CmsNavigationKey = keyof typeof cmsConfig.navigations;
export const cmsNavigationKeys: CmsNavigationKey[] = [];

