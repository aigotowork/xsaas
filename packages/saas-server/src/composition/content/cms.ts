/** @aiPurpose Load the CMS native reader only when an enabled CMS source needs I/O. */
import "server-only";
import { cache } from "react";
import type { ContentCmsGateway } from "@xsaas/saas-server/modules/content/index.ts";

/** A request-local lazy adapter keeps file-only reads independent of CMS/D1 construction. */
export const createApplicationContentCmsGateway = cache(function createApplicationContentCmsGateway(): ContentCmsGateway {
  let reader: Promise<ContentCmsGateway> | undefined;
  function loadReader(): Promise<ContentCmsGateway> {
    reader ??= import("../cms/content").then(({ createApplicationCmsContentReader }) => createApplicationCmsContentReader());
    return reader;
  }
  return {
    listEntries: async (input) => (await loadReader()).listEntries(input),
    listNavigation: async (input) => (await loadReader()).listNavigation(input),
    listTagLabels: async (input) => (await loadReader()).listTagLabels(input),
    readPublishedBody: async (input) => (await loadReader()).readPublishedBody(input),
    findDocsRedirect: async (input) => (await loadReader()).findDocsRedirect(input),
    searchDocs: async (input) => (await loadReader()).searchDocs(input),
  };
});
