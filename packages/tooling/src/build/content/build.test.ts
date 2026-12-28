/** @aiPurpose Exercise file-content publication, strict input boundaries and honest text artifacts. */
import { mkdtemp, mkdir, rm, symlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { ENABLED_LOCALES } from "@xsaas/app/config/i18n/config.ts";
import { localizedPathname } from "@xsaas/i18n/localized-pathname.ts";
import type { ContentConfig } from "@xsaas/saas-server/modules/content/contracts.ts";
import { FILE_CONTENT_LIMITS as limits } from "@xsaas/saas-server/modules/content/schemas/limits.ts";
import { buildFileContent } from "./build.ts";
import { resolveFileMarkdownCapability } from "@xsaas/saas-server/modules/content/mdx/index.ts";

const temporary: string[] = [];
const locale = ENABLED_LOCALES[0];
const release = "content-test-release";
const now = new Date("2026-11-01T12:00:00Z");
const config: ContentConfig = { collections: {
  blog: { enabled: true, indexing: "allow", sitemap: "include", sources: [{ id: "articles", kind: "mdx", root: "content/blog" }] },
  docs: { enabled: true, indexing: "allow", sitemap: "include", sources: [{ id: "guides", kind: "mdx", root: "content/docs", mount: "/docs/guides" }] },
} };

afterEach(async () => {
  await Promise.all(temporary.splice(0).map((directory) => rm(directory, { recursive: true, force: true })));
});

async function fixture() {
  const rootDir = await mkdtemp(path.join(os.tmpdir(), "content-build-test-"));
  temporary.push(rootDir);
  return {
    rootDir,
    async write({ file = `content/docs/${locale}/start.mdx`, metadata = "", body = "## Read\n\nBody.", status = "published", id = "start" }: { file?: string; metadata?: string; body?: string; status?: string; id?: string } = {}) {
      const target = path.join(rootDir, file);
      await mkdir(path.dirname(target), { recursive: true });
      await writeFile(target, `---\nid: ${id}\ntitle: Guide\ndescription: A useful guide.\nstatus: ${status}\n${metadata}\n---\n${body}\n`);
      return target;
    },
    build: () => buildFileContent({ config, rootDir, release, now }),
  };
}

describe("file content generation", () => {
  it("keeps directory READMEs out of publication while compiling Markdown and MDX articles", async () => {
    const f = await fixture();
    await f.write();
    await f.write({ file: `content/docs/${locale}/guide.md`, id: "guide" });
    const readmes = ["content/blog/README.md", "content/docs/README.md", `content/docs/${locale}/README.md`, `content/docs/${locale}/chapter/README.md`, `content/docs/${locale}/chapter/notes/readme.md`];
    for (const file of readmes) {
      const target = path.join(f.rootDir, file);
      await mkdir(path.dirname(target), { recursive: true });
      await writeFile(target, "# Directory orientation\n\nEngineering navigation, without article frontmatter.\n");
    }
    const result = await f.build();
    expect(result.manifest.entries.map((entry) => entry.id).sort()).toEqual(["guide", "start"]);
    expect(result.bodies.size).toBe(2);
    expect(result.diagnostics.map((item) => item.repositoryPath).sort()).toEqual([`content/docs/${locale}/guide.md`, `content/docs/${locale}/start.mdx`]);
  });

  it("compiles GFM, static notes, duplicate anchors and syntax highlighting with complete text", async () => {
    const f = await fixture();
    await f.write({ body: "## Read\n\n## Read\n\n## 中文\n\n<Callout>\n\nA **visible** note.\n\n</Callout>\n\n| A | B |\n| - | - |\n| 1 | 2 |\n\n- [x] Done\n\n```js\nconst answer = 42;\n```" });
    const result = await f.build();
    const entry = result.manifest.entries[0];
    const text = result.text[locale]![entry.bodyToken];
    expect(entry.headings.map((heading) => heading.id)).toEqual(["read", "read-2", "section"]);
    expect(entry.contentPresence).toBe("present");
    expect(text.markdown).toContain('<a id="read-2"></a>');
    expect(text.markdown).toContain("> A **visible** note.");
    expect(text.markdown).toMatch(/[-*] \[x\] Done/);
    expect(text.searchText).toContain("A visible note.");
    const compiled = result.bodies.get(entry.bodyToken)!.code;
    expect(compiled).toContain("hljs-keyword");
    expect(compiled).toContain('id: "read-2"');
    expect(compiled).not.toMatch(/evaluate\(|new Function|node:fs/);
  });

  it("keeps drafts and archived bodies out of public artifacts while retaining minimal locators", async () => {
    const f = await fixture();
    await f.write({ status: "draft", body: "Private draft sentinel" });
    await f.write({ file: `content/docs/${locale}/archived.mdx`, status: "archived", id: "archived", body: "Private archive sentinel" });
    const result = await f.build();
    expect(result.manifest.entries).toEqual([]);
    expect(result.bodies.size).toBe(0);
    expect(result.text).toEqual({});
    expect(JSON.stringify(result.manifest)).not.toContain("Private draft sentinel");
    expect(result.diagnostics.find((item) => item.id === "start")?.repositoryPath).toBe(`content/docs/${locale}/start.mdx`);
    expect(JSON.stringify(result.diagnostics)).not.toContain("Private draft sentinel");
  });

  it("publishes a real non-default translation without requiring a default-language file", async () => {
    const f = await fixture();
    const actualLocale = ENABLED_LOCALES.at(-1)!;
    await f.write({ file: `content/docs/${actualLocale}/guide.md`, body: "## 指南\n\n真实正文。" });
    const result = await f.build();
    expect(result.manifest.entries.map((entry) => entry.locale)).toEqual([actualLocale]);
    expect(result.text[actualLocale]).toBeDefined();
    expect(result.manifest.release).toBe(release);
  });

  it("preserves explicit unsupported JSX without claiming complete Markdown or body search", async () => {
    const f = await fixture();
    await f.write({ body: "## Dynamic {2 + 2}\n\n{1 + 1}" });
    await expect(f.build()).rejects.toThrow("content.text-adapter-required");
    await f.write({ body: "## Dynamic {2 + 2}\n\n{1 + 1}", metadata: "discovery:\n  markdown: unsupported\n  search: summary" });
    const result = await f.build();
    const entry = result.manifest.entries[0];
    expect(entry.headings).toEqual([]);
    expect(entry.contentPresence).toBe("unknown");
    expect(result.text[locale]![entry.bodyToken]).toEqual({ markdown: null, searchText: "Guide\nA useful guide." });
    expect(resolveFileMarkdownCapability({ capabilities: result.routeCapabilities, locale, pathname: "/docs/guides/start" })).toBe("unsupported");
    expect(resolveFileMarkdownCapability({ capabilities: result.routeCapabilities, locale, pathname: "/docs/guides/missing" })).toBe("not-found");
    expect(resolveFileMarkdownCapability({ capabilities: result.routeCapabilities, locale, pathname: "/docs/api" })).toBeNull();
    expect(JSON.stringify(result.routeCapabilities)).not.toMatch(/frontmatter|description|bodyToken|repositoryPath/);
  });

  it("keeps a disabled Markdown representation independently searchable", async () => {
    const f = await fixture();
    await f.write({ metadata: "discovery:\n  markdown: disabled" });
    const result = await f.build();
    const text = result.text[locale]![result.manifest.entries[0].bodyToken];
    expect(text.markdown).toBeNull();
    expect(text.searchText).toContain("Body.");
  });

  it("rewrites source links to real public locales and checks their anchors", async () => {
    const f = await fixture();
    const targetLocale = ENABLED_LOCALES.at(-1)!;
    await f.write({ file: `content/docs/${targetLocale}/next.md`, metadata: "slug: next" });
    const source = path.join(f.rootDir, `content/docs/${locale}/from.mdx`);
    await mkdir(path.dirname(source), { recursive: true });
    await writeFile(source, `---\nid: from\ntitle: From\ndescription: Source.\nstatus: published\n---\n[Next](../${targetLocale}/next.md#read)\n`);
    const result = await f.build();
    const entry = result.manifest.entries.find((item) => item.id === "from")!;
    expect(result.text[locale]![entry.bodyToken].markdown).toContain(`${localizedPathname({ pathname: "/docs/guides/next", locale: targetLocale })}#read`);
    await writeFile(source, `---\nid: from\ntitle: From\ndescription: Source.\nstatus: published\n---\n[Next](../${targetLocale}/next.md#missing)\n`);
    await expect(f.build()).rejects.toThrow("content.unknown-anchor");
  });

  it("rejects aliases which shadow a canonical path or another logical identity", async () => {
    const f = await fixture();
    await f.write({ metadata: "aliases:\n  - id: old-start\n    slug: start" });
    await expect(f.build()).rejects.toThrow("content.self-alias");
    await f.write({ metadata: "aliases:\n  - id: old-start\n    slug: old\n  - id: old-start\n    slug: older" });
    await expect(f.build()).rejects.toThrow("content.duplicate-id");
  });

  it("allows imports only from explicit registered component modules and rejects metadata exports", async () => {
    const f = await fixture();
    await f.write({ body: 'import Counter from "./counter.tsx"\n\n<Counter />', metadata: "discovery:\n  markdown: unsupported\n  search: summary" });
    await expect(f.build()).rejects.toThrow("content.import-not-allowed");
    await expect(buildFileContent({ config, rootDir: f.rootDir, release, now, allowedImports: ["./counter.tsx"] })).resolves.toHaveProperty("manifest");
    await f.write({ body: "export const metadata = {}" });
    await expect(f.build()).rejects.toThrow("content.import-not-allowed");
  });

  it.each([
    ["title: Duplicate", "content.invalid-yaml"],
    ["extra: unexpected", "content.invalid-frontmatter"],
    ["publishedAt: 2026-11-01", "content.invalid-frontmatter"],
    ["modifiedAt: .nan", "content.invalid-frontmatter"],
    ["authors: &people []", "content.yaml-reference-or-tag"],
    ["tags: !!seq []", "content.yaml-reference-or-tag"],
    ["seo: {<<: {sitemap: exclude}}", "content.invalid-frontmatter"],
    ["slug: ../escape", "content.invalid-frontmatter"],
    ["slug: one%2ftwo", "content.invalid-frontmatter"],
    ["slug: /absolute", "content.invalid-frontmatter"],
    ["cover: {url: /api/cms-images/private, alt: Cover}", "content.invalid-image"],
    ["cover: {url: https://unapproved.invalid/image.png, alt: Cover}", "content.invalid-image"],
  ])("rejects invalid metadata %s", async (metadata, code) => {
    const f = await fixture();
    await f.write({ metadata });
    await expect(f.build()).rejects.toThrow(code);
  });

  it("rejects unknown locales, engineering roots, symlinks, oversized source and missing blog dates", async () => {
    const f = await fixture();
    const file = await f.write({ file: "content/docs/unknown/start.mdx" });
    await expect(f.build()).rejects.toThrow("content.invalid-locale");
    await rm(file);
    await f.write({ file: `content/blog/${locale}/start.mdx` });
    await expect(f.build()).rejects.toThrow("content.invalid-date");
    await rm(path.join(f.rootDir, "content/blog"), { recursive: true });
    const good = await f.write();
    await symlink(good, path.join(path.dirname(good), "linked.mdx"));
    await expect(f.build()).rejects.toThrow("content.symlink");
    await rm(path.join(path.dirname(good), "linked.mdx"));
    await writeFile(good, "x".repeat(limits.sourceBytes + 1));
    await expect(f.build()).rejects.toThrow("content.source-limit");
    const badConfig = structuredClone(config);
    badConfig.collections.docs.sources = [{ id: "engineering", kind: "mdx", root: "docs" }];
    await expect(buildFileContent({ config: badConfig, rootDir: f.rootDir, release, now })).rejects.toThrow("content.invalid-root");
  });

  it("rejects extra H1s and future publication dates", async () => {
    const f = await fixture();
    await f.write({ body: "# Second H1" });
    await expect(f.build()).rejects.toThrow("content.heading-limit");
    await f.write({ metadata: 'publishedAt: "2099-01-01T00:00:00Z"' });
    await expect(f.build()).rejects.toThrow("content.invalid-date");
  });

  it("rejects runtime imports and evaluation even when machine text is explicitly unsupported", async () => {
    const f = await fixture();
    for (const expression of ['import("node:fs")', 'new Function("return 1")()', 'eval("1 + 1")']) {
      await f.write({ body: `{${expression}}`, metadata: "discovery:\n  markdown: unsupported\n  search: summary" });
      await expect(f.build()).rejects.toThrow("content.dynamic-code-not-allowed");
    }
  });

  it("rejects a symlink in a root ancestor and image references to an unapproved host", async () => {
    const f = await fixture();
    await f.write({ body: "![Cover][cover]\n\n[cover]: https://unapproved.invalid/image.png" });
    await expect(f.build()).rejects.toThrow("content.invalid-image");
    await mkdir(path.join(f.rootDir, "docs"), { recursive: true });
    await symlink(path.join(f.rootDir, "docs"), path.join(f.rootDir, "alias"));
    const badConfig = structuredClone(config);
    badConfig.collections.docs.sources = [{ id: "alias", kind: "mdx", root: "alias/guides" }];
    await expect(buildFileContent({ config: badConfig, rootDir: f.rootDir, release, now })).rejects.toThrow("content.symlink");
  });

  it("suppresses machine advertisements in disabled CMS partitions without hiding reserved code pages", () => {
    const capabilities = { release, pages: [], partitions: [{ collection: "docs" as const, enabled: false, source: { id: "cms-guides", kind: "cms" as const, mount: "/docs" } }] };
    expect(resolveFileMarkdownCapability({ capabilities, locale, pathname: "/docs/guide" })).toBe("not-found");
    expect(resolveFileMarkdownCapability({ capabilities, locale, pathname: "/docs/api" })).toBeNull();
    capabilities.partitions[0].enabled = true;
    expect(resolveFileMarkdownCapability({ capabilities, locale, pathname: "/docs/guide" })).toBeNull();
  });

  it("fails explicit frontmatter and heading budgets rather than truncating public artifacts", async () => {
    const f = await fixture();
    await f.write({ metadata: `# ${"x".repeat(limits.frontmatterBytes)}` });
    await expect(f.build()).rejects.toThrow("content.frontmatter-limit");
    await f.write({ body: Array.from({ length: limits.headings + 1 }, (_, index) => `## Section ${index}`).join("\n\n") });
    await expect(f.build()).rejects.toThrow("content.heading-limit");
  });

  it("resolves public registry references without publishing account email or accepting missing authors", async () => {
    const f = await fixture();
    await f.write({ file: `content/blog/${locale}/start.mdx`, metadata: 'publishedAt: "2026-10-01T00:00:00Z"\nauthors: [editor]\ntags: [guide]' });
    await expect(f.build()).rejects.toThrow("content.invalid-registry-reference");
    await writeFile(path.join(f.rootDir, "content/blog/authors.json"), JSON.stringify([{ id: "editor", name: "Repository Author" }]));
    await writeFile(path.join(f.rootDir, "content/blog/tags.json"), JSON.stringify([{ id: "guide", slug: "guides", label: "Guides" }]));
    const result = await f.build();
    expect(result.manifest.registries.articles.authors[0].name).toBe("Repository Author");
    await writeFile(path.join(f.rootDir, "content/blog/authors.json"), JSON.stringify([{ id: "editor", name: "Repository Author", email: "private@example.invalid" }]));
    await expect(f.build()).rejects.toThrow();
  });

  it("rejects an impossible calendar date and reserved Blog route slugs", async () => {
    const f = await fixture();
    await f.write({ metadata: 'publishedAt: "2026-02-30T00:00:00Z"' });
    await expect(f.build()).rejects.toThrow("content.invalid-frontmatter");
    await rm(path.join(f.rootDir, "content/docs"), { recursive: true });
    for (const slug of ["123", "authors", "tags", "nested/route"]) {
      await f.write({ file: `content/blog/${locale}/start.mdx`, metadata: `publishedAt: "2026-10-01T00:00:00Z"\nslug: "${slug}"` });
      await expect(f.build()).rejects.toThrow("content.reserved-slug");
    }
  });

  it("recognizes an image-only body independently from search text", async () => {
    const f = await fixture();
    await f.write({ body: "![](/logo.svg)" });
    const result = await f.build();
    expect(result.manifest.entries[0].contentPresence).toBe("present");
    expect(result.text[locale]![result.manifest.entries[0].bodyToken].markdown).toContain("![](/logo.svg)");
  });
});
