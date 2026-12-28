import type { ContentConfig } from "@xsaas/saas-server/modules/content/contracts.ts";

export const contentConfig: ContentConfig = {
  collections: {
    blog: { enabled: false, indexing: "deny", sitemap: "exclude", sources: [] },
    docs: { enabled: false, indexing: "deny", sitemap: "exclude", sources: [] },
  },
};
