import { expect, test } from "vitest";
import { validateContentConfig, isContentPathAllowed } from "../configuration";
import type { ContentConfig } from "../contracts";

function fileConfig(): ContentConfig {
  return { collections: {
    blog: { enabled: true, indexing: "allow", sitemap: "include", sources: [{ id: "articles", kind: "mdx", root: "content/blog" }] },
    docs: { enabled: true, indexing: "allow", sitemap: "include", sources: [{ id: "guides", kind: "mdx", root: "content/docs", mount: "/docs/guides" }] },
  } };
}

test("CMS sources require the deployment capability, while files work without it", () => {
  const config = fileConfig();
  const source = { id: "cms-fixture", kind: "cms" as const };
  config.collections.blog.sources = [source];
  expect(validateContentConfig({ config, cmsEnabled: true })).toEqual([]);
  expect(validateContentConfig({ config, cmsEnabled: false })).toContain(`source:${source.id}:cms-disabled`);
  expect(validateContentConfig({ config: fileConfig(), cmsEnabled: false })).toEqual([]);
});

test("rejects ancestor partitions, duplicate source IDs and roots outside product content", () => {
  const config = fileConfig();
  config.collections.docs.sources = [
    { id: "same", kind: "mdx", root: "docs/engineering", mount: "/docs/guides" },
    { id: "same", kind: "mdx", root: "content/docs", mount: "/docs/guides/nested" },
  ];
  expect(validateContentConfig({ config, cmsEnabled: true })).toEqual(expect.arrayContaining([
    "source:same:invalid-root", "source:same:invalid-id", "source:same:same:overlapping-partitions",
  ]));
});

test("keeps explicit mixed partitions disjoint and protects code and pagination routes", () => {
  const config = fileConfig();
  config.collections.docs.sources = [{ id: "community", kind: "cms", mount: "/docs/community" }, ...config.collections.docs.sources];
  expect(validateContentConfig({ config, cmsEnabled: true })).toEqual([]);
  const docs = { id: "docs", kind: "cms" as const, mount: "/docs" };
  expect(isContentPathAllowed({ collection: "docs", source: docs, pathname: "/docs/api/errors" })).toBe(false);
  expect(isContentPathAllowed({ collection: "docs", source: docs, pathname: "/docs/guide" })).toBe(true);
  for (const slug of ["123", "authors", "tags"]) {
    expect(isContentPathAllowed({ collection: "blog", source: { id: "blog", kind: "cms" }, pathname: `/blog/${slug}` })).toBe(false);
  }
});
