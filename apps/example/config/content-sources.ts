import type { ContentConfig } from "@xsaas/saas-server/modules/content/contracts.ts";

export const contentConfig: ContentConfig = {
  collections: {
    blog: { enabled: false, indexing: "deny", sitemap: "exclude", sources: [] },
    docs: { enabled: true, indexing: "deny", sitemap: "exclude", sources: [{ id: "lumen-guides", kind: "mdx", root: "content/guides", mount: "/docs" }] },
  },
};

