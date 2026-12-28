import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, expect, test, vi } from "vitest";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import { compiledContent } from "../tests/fixtures";
import type { ContentConfig } from "../contracts";
import type { FileContentBodyModule } from "../file-types";
import { buildFileContent, type ContentBuild } from "@xsaas/tooling/build/content/build.ts";
import { generatedModuleSource } from "@xsaas/tooling/build/generated-module.ts";
import { contentModuleImports } from "@xsaas/tooling/build/content/imports.ts";

const fixture = vi.hoisted(() => {
  const config: ContentConfig = { collections: {
    blog: { enabled: true, indexing: "allow", sitemap: "include", sources: [{ id: "blog-files", kind: "mdx", root: "content/blog" }] },
    docs: { enabled: false, indexing: "allow", sitemap: "include", sources: [] },
  } };
  const state: { config: ContentConfig; build: ContentBuild | null; bodies: Record<string, () => Promise<FileContentBodyModule>> } = { config, build: null, bodies: {} };
  return state;
});

vi.mock("server-only", () => ({}));
vi.mock("virtual:content-bodies", () => ({ default: fixture.bodies }));
vi.mock("virtual:content-text", () => ({ default: {
  [DEFAULT_LOCALE]: async () => ({ default: fixture.build!.text[DEFAULT_LOCALE] }),
} }));
vi.mock("@xsaas/saas-cloudflare/database/index.ts", () => { throw new Error("File Blog must not load D1"); });

let rootDir: string;
beforeAll(async () => {
  rootDir = await mkdtemp(path.join(os.tmpdir(), "blog-provider-"));
  const directory = path.join(rootDir, "content/blog", DEFAULT_LOCALE);
  await mkdir(directory, { recursive: true });
  await writeFile(path.join(rootDir, "content/blog/authors.json"), JSON.stringify([{ id: "ada", name: "Ada" }]));
  await writeFile(path.join(rootDir, "content/blog/tags.json"), JSON.stringify([{ id: "react", slug: "react", label: "React" }]));
  await writeFile(path.join(directory, "hello.mdx"), "---\nid: hello\ntitle: File Blog\ndescription: A real compiled article.\nstatus: published\npublishedAt: 2026-01-01T00:00:00.000Z\nauthors: [ada]\ntags: [react]\naliases: [{id: old, slug: old}]\n---\n## Introduction\n\nA **compiled** file body.\n");
  await writeFile(path.join(directory, "private.mdx"), "---\nid: private\ntitle: Private\ndescription: A draft.\nstatus: draft\n---\nPrivate sentinel.\n");
  fixture.build = await buildFileContent({ config: fixture.config, rootDir, release: "blog-provider-test" });
  let index = 0;
  for (const [token, body] of fixture.build.bodies) {
    const file = path.join(rootDir, `body-${index++}.mjs`);
    const { runtimeImports } = contentModuleImports({ allowedImports: [] });
    const code = generatedModuleSource({ code: body.code, imports: runtimeImports.map((specifier) => ({ specifier, target: import.meta.resolve(specifier) })) });
    await writeFile(file, code);
    fixture.bodies[token] = () => import(/* @vite-ignore */ pathToFileURL(file).href);
  }
});

afterAll(async () => {
  if (rootDir) {
    await rm(rootDir, { recursive: true, force: true });
  }
});

test("connects real compiled MDX through the source, Blog collection, article, body renderer, facets and JSON-LD with CMS disabled", async () => {
  const [{ createBlogReader }, { ContentBody }, { selectBlogFacet }, { buildBlogPostGraph }] = await Promise.all([
    import("./service"), import("../render-body"), import("./selectors"), import("@xsaas/saas-server/modules/seo/index.ts"),
  ]);
  const { content, seo } = compiledContent({ config: fixture.config, files: {
    manifest: fixture.build!.manifest, readDiagnostics: async () => fixture.build!.diagnostics,
    readText: async ({ token, locale }) => fixture.build!.text[locale]?.[token] ?? null,
  } });
  const { readCollection: readBlogCollection, readPost: readBlogPost } = createBlogReader({ content, seo });
  const collection = await readBlogCollection(DEFAULT_LOCALE);
  expect(collection.posts.map((post) => post.facts.title)).toEqual(["File Blog"]);
  expect(collection.authors[0].id).toBe("blog-files:ada");
  expect(selectBlogFacet({ posts: collection.posts, facet: { type: "author", routeParam: collection.authors[0].routeParam } })?.posts).toHaveLength(1);
  expect(selectBlogFacet({ posts: collection.posts, facet: { type: "tag", slug: "react" } })?.posts).toHaveLength(1);
  await expect(readBlogPost({ locale: DEFAULT_LOCALE, slug: "old" })).rejects.toThrow("NEXT_REDIRECT");
  const post = await readBlogPost({ locale: DEFAULT_LOCALE, slug: "hello" });
  expect(post.headings).toMatchObject([{ id: "introduction", text: "Introduction" }]);
  expect(post.markdown).toContain("A **compiled** file body.");
  expect(post.facts.publishedAt).toBe("2026-01-01T00:00:00.000Z");
  expect(post.facts.modified).toBeUndefined();
  const html = renderToStaticMarkup(await ContentBody({ body: post.body }));
  expect(html).toContain('<h2 id="introduction">Introduction</h2>');
  expect(html).toContain("<strong>compiled</strong>");
  const graph = JSON.stringify(await buildBlogPostGraph({ post }));
  expect(graph).toContain(collection.authors[0].routeParam);
  expect(graph).toContain("2026-01-01T00:00:00.000Z");
  expect(graph).not.toContain("dateModified");
  expect(html + graph).not.toContain("Private sentinel");
});
