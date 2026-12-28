/** @aiPurpose Assemble request-scoped content readers without loading CMS for file-only reads. */
import "server-only";
import { cache } from "react";
import manifest from "virtual:content-manifest";
import { contentConfig } from "@xsaas/app/config/content-sources.ts";
import { CMS_ENABLED } from "@xsaas/app/config/cms.ts";
import { createContentService, createCmsContentSource, type ContentCmsGateway, type ContentFiles, type ContentService } from "@xsaas/saas-server/modules/content/index.ts";
import { createDocsReader, createDocsSearch, type DocsReader } from "@xsaas/saas-server/modules/content/docs/index.ts";
import { requireAdmin } from "@xsaas/saas-server/composition/identity/current-session.ts";
import { createApplicationContentCmsGateway } from "./cms";
import { collectCodePageFacts } from "@xsaas/saas-server/modules/content/sources/code.ts";
import { collectBlogPageFacts } from "@xsaas/saas-server/modules/content/blog/page-facts.ts";

const files: ContentFiles = {
  manifest,
  readDiagnostics: async () => (await import("virtual:content-diagnostics")).default,
  readText: async (input) => (await import("@xsaas/saas-server/modules/content/mdx/runtime/index.ts")).loadFileContentText(input),
};

export const createApplicationContentService = cache(createApplicationFreshContentService);

export function createApplicationFreshContentService(): ContentService {
  return assembleContentService({ gateway: createApplicationContentCmsGateway() });
}

function assembleContentService({ gateway }: { gateway: ContentCmsGateway }): ContentService {
  return createContentService({
    config: contentConfig, cmsEnabled: CMS_ENABLED, files, requireAdmin, now: Date.now,
    pageFacts: { collectCodePageFacts, collectBlogPageFacts },
    cms: createCmsContentSource({ gateway, enabled: CMS_ENABLED }),
  });
}

export const createApplicationDocsReader = cache(function createApplicationDocsReader(): DocsReader {
  const cms = createApplicationContentCmsGateway();
  const content = assembleContentService({ gateway: cms });
  const search = createDocsSearch({
    content, cms, files, config: contentConfig, cmsEnabled: CMS_ENABLED,
    searchRoutes: async (input) => (await import("@xsaas/saas-server/modules/cms/search/index.ts")).searchDocsRoutes(input),
  });
  return createDocsReader({ content, cms, config: contentConfig, cmsEnabled: CMS_ENABLED, search });
});
