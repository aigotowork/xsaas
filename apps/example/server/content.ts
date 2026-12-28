import "server-only";
import manifest from "virtual:content-manifest";
import { createContentService } from "@xsaas/saas-server/modules/content/service.ts";
import type { ContentFiles, ContentSourceReader } from "@xsaas/saas-server/modules/content/ports.ts";
import { contentConfig } from "../config/content-sources.ts";

const cms: ContentSourceReader = {
  collect() { throw new Error("Lumen does not select a CMS source."); },
  read() { throw new Error("Lumen does not select a CMS source."); },
};

/** Bind the shared native content service to this app's real, build-validated file publication. */
export function createExampleContent(files: ContentFiles = {
  manifest,
  readDiagnostics: async () => (await import("virtual:content-diagnostics")).default,
  readText: async (input) => (await import("@xsaas/saas-server/modules/content/mdx/runtime/index.ts")).loadFileContentText(input),
}) {
  return createContentService({ config: contentConfig, cmsEnabled: false, files, cms, now: Date.now,
    requireAdmin: async () => { throw new Error("Lumen exposes only public publication data."); } });
}

