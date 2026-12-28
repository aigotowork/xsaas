import { describe, expect, test, vi } from "vitest";
import { contentConfig } from "@xsaas/app/config/content-sources.ts";
import { INDEXED_DOCS_ROUTES } from "@xsaas/app/config/constants/public-site/docs-routes.ts";

vi.mock("server-only", () => ({}));
vi.mock("@xsaas/saas-cloudflare/database/index.ts", () => { throw new Error("Public navigation must not load D1"); });
vi.mock("@xsaas/saas-server/composition/cms/reads/navigation.ts", () => { throw new Error("Public navigation must not load CMS"); });

const { getPublicNavigationLinks } = await import("./public-navigation-links");

describe("public navigation links", () => {
  test("keeps enabled empty collections and code Docs accessible without CMS reads", () => {
    expect(getPublicNavigationLinks()).toEqual({
      hasBlogPosts: contentConfig.collections.blog.enabled,
      hasDocsPages: contentConfig.collections.docs.enabled || INDEXED_DOCS_ROUTES.length > 0,
    });
  });
});
