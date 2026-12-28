import type { ContentConfig } from "@xsaas/saas-server/modules/content/index.ts";

export const contentConfig: ContentConfig = {
  collections: {
    blog: {
      enabled: true,
      indexing: "allow",
      sitemap: "include",
      sources: [{ id: "blog-cms", kind: "cms" }],
    },
    docs: {
      enabled: true,
      indexing: "allow",
      sitemap: "include",
      sources: [{ id: "docs-cms", kind: "cms", mount: "/docs" }],
    },
  },
};
