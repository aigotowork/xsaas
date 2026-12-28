/** @aiPurpose Build a validated, published-only content generation from declared product roots. */
import { lstat, readFile, realpath } from "node:fs/promises";
import path from "node:path";
import { ENABLED_LOCALES, isKnownLocale, type Locale } from "@xsaas/app/config/i18n/config.ts";
import { localizedPathname } from "@xsaas/i18n/localized-pathname.ts";

import type { ContentConfig, ContentSourceConfig } from "@xsaas/saas-server/modules/content/contracts.ts";
import type { FileContentDiagnostic, FileContentEntry, FileContentManifest, FileContentText, FileContentRouteCapabilities } from "@xsaas/saas-server/modules/content/file-types.ts";

import type { FileContentFrontmatter } from "@xsaas/saas-server/modules/content/schemas/frontmatter.ts";
import { fileContentAuthorsSchema, fileContentTagsSchema } from "@xsaas/saas-server/modules/content/schemas/registry.ts";
import { FILE_CONTENT_LIMITS as limits } from "@xsaas/saas-server/modules/content/schemas/limits.ts";
import { analyzeContent } from "./analyze.ts";
import { readFrontmatter } from "./frontmatter.ts";
import { discoverContentFiles, validateContentImage, validateContentSlug } from "./paths.ts";

export interface ContentBuildOptions {
  config: ContentConfig;
  release: string;
  rootDir?: string;
  allowedImports?: readonly string[];
  allowedImageHosts?: readonly string[];
  now?: Date;
}
export interface ContentBuild {
  manifest: FileContentManifest;
  diagnostics: FileContentDiagnostic[];
  bodies: Map<string, { code: string; file: string }>;
  text: Partial<Record<Locale, Record<string, FileContentText>>>;
  watchedFiles: string[];
  roots: string[];
  routeCapabilities: FileContentRouteCapabilities;
}
interface Document {
  file: string;
  source: string;
  sourceConfig: ContentSourceConfig;
  entry: FileContentEntry;
  pathname: string;
  public: boolean;
}

/** @aiPurpose Materialize one atomic content generation. @aiUsage Called by the Vite plugin and isolated build tests. */
export async function buildFileContent(options: ContentBuildOptions): Promise<ContentBuild> {
  const rootDir = await realpath(options.rootDir ?? process.cwd());
  const now = options.now ?? new Date();
  if (!options.release || options.release.length > 128 || !Number.isFinite(now.getTime())) {
    throw new Error("content.invalid-build-basis");
  }
  const { documents, registries, watchedFiles, roots } = await readDocuments({ options, rootDir, now });
  const { diagnostics, bodies, text } = await analyzeDocuments({ documents, options, rootDir });
  const entries = documents.filter((item) => item.public).map((item) => item.entry)
    .sort((left, right) => left.bodyToken.localeCompare(right.bodyToken));
  const manifest: FileContentManifest = { release: options.release, entries, registries };
  if (Buffer.byteLength(JSON.stringify(manifest)) > limits.manifestBytes) {
    throw new Error("content.manifest-limit");
  }
  const routeCapabilities: FileContentRouteCapabilities = {
    release: options.release,
    partitions: (["blog", "docs"] as const).flatMap((collection) => options.config.collections[collection].sources.map((source) => ({
      collection, enabled: options.config.collections[collection].enabled,
      source: { id: source.id, kind: source.kind, ...(source.mount ? { mount: source.mount } : {}), ...(source.slugPrefix ? { slugPrefix: source.slugPrefix } : {}) },
    }))),
    pages: documents.filter((document) => document.public).map((document) => ({ locale: document.entry.locale, pathname: document.pathname, markdown: document.entry.frontmatter.discovery.markdown })),
  };
  return { manifest, diagnostics, bodies, text, watchedFiles, roots, routeCapabilities };
}

async function readDocuments({ options, rootDir, now }: { options: ContentBuildOptions; rootDir: string; now: Date }) {
  const documents: Document[] = [];
  const registries: Record<string, FileContentManifest["registries"][string]> = {};
  const watchedFiles: string[] = [];
  const roots: string[] = [];
  const identities = new Set<string>();
  const routes = new Set<string>();
  const sourceIds = new Set<string>();

  for (const collection of ["blog", "docs"] as const) {
    await readCollectionDocuments(collection);
  }
  return { documents, registries, watchedFiles, roots };

  async function readCollectionDocuments(collection: "blog" | "docs") {
    const config = options.config.collections[collection];
    let count = 0;
    for (const source of config.sources) {
      if (sourceIds.has(source.id)) {
        throw new Error(`content.duplicate-source ${source.id}`);
      }
      sourceIds.add(source.id);
      if (source.kind !== "mdx") {
        continue;
      }
      if (!source.root) {
        throw new Error(`content.root-required ${source.id}`);
      }
      const files = await discoverContentFiles({ rootDir, root: source.root });
      const absoluteRoot = path.resolve(rootDir, source.root);
      roots.push(absoluteRoot);
      count += files.length;
      if (count > limits.variantsPerCollection) {
        throw new Error(`content.variant-limit ${collection}`);
      }
      await readSourceDocuments({ collection, source, absoluteRoot, files, enabled: config.enabled });
    }
  }

  async function readSourceDocuments({ collection, source, absoluteRoot, files, enabled }: {
    collection: "blog" | "docs"; source: ContentSourceConfig; absoluteRoot: string; files: string[]; enabled: boolean;
  }) {
    const { authors, tags, files: registryFiles } = await readSourceRegistries({ absoluteRoot, allowedImageHosts: options.allowedImageHosts ?? [] });
    watchedFiles.push(...files, ...registryFiles);
    if (enabled) {
      registries[source.id] = { authors, tags };
    }
    for (const file of files) {
      const document = await readDocument({ file, absoluteRoot, rootDir, source, collection, enabled, now,
        authors: authors.map((item) => item.id), tags: tags.map((item) => item.id), allowedImageHosts: options.allowedImageHosts ?? [] });
      claimDocument({ document, identities, routes });
      documents.push(document);
    }
  }
}

async function readSourceRegistries({ absoluteRoot, allowedImageHosts }: { absoluteRoot: string; allowedImageHosts: readonly string[] }) {
  const authorsPath = path.join(absoluteRoot, "authors.json");
  const tagsPath = path.join(absoluteRoot, "tags.json");
  const authors = fileContentAuthorsSchema.parse(await readRegistry(authorsPath));
  const tags = fileContentTagsSchema.parse(await readRegistry(tagsPath));
  assertUnique({ values: authors.map((item) => item.id), file: authorsPath });
  assertUnique({ values: tags.map((item) => item.id), file: tagsPath });
  assertUnique({ values: tags.map((item) => item.slug), file: tagsPath });
  for (const author of authors) {
    if (author.avatar) {
      validateContentImage({ url: author.avatar, allowedImageHosts });
    }
    if (author.url && !isHttpsUrl(author.url)) {
      throw new Error(`content.invalid-author-url ${authorsPath}:${author.id}`);
    }
  }
  return { authors, tags, files: [authorsPath, tagsPath] };
}

async function analyzeDocuments({ documents, options, rootDir }: { documents: Document[]; options: ContentBuildOptions; rootDir: string }) {
  const diagnostics: FileContentDiagnostic[] = [];
  const byFile = new Map(documents.map((document) => [document.file, document]));
  const links: { target: Document; anchor: string; file: string }[] = [];
  const bodies: ContentBuild["bodies"] = new Map();
  const text: ContentBuild["text"] = {};
  const searchBytes = new Map<Locale, number>();
  for (const document of documents) {
    const analyzed = await analyzeContent({
      source: document.source, file: document.file, frontmatter: document.entry.frontmatter,
      allowedImports: options.allowedImports ?? [],
      validateImage: (url) => validateContentImage({ url, allowedImageHosts: options.allowedImageHosts ?? [] }),
      resolveLink: (url) => resolveContentLink({ url, document, byFile, links }),
    });
    document.entry.headings = analyzed.headings;
    document.entry.contentPresence = analyzed.contentPresence;
    diagnostics.push({ ...document.entry, repositoryPath: path.relative(rootDir, document.file).split(path.sep).join("/") });
    if (document.public) {
      bodies.set(document.entry.bodyToken, { code: analyzed.code, file: document.file });
      const shard = text[document.entry.locale] ??= {};
      shard[document.entry.bodyToken] = { markdown: analyzed.markdown, searchText: analyzed.searchText };
      const bytes = (searchBytes.get(document.entry.locale) ?? 0) + Buffer.byteLength(analyzed.searchText);
      if (bytes > limits.searchBytesPerLocale) {
        throw new Error(`content.search-limit ${document.entry.locale}`);
      }
      searchBytes.set(document.entry.locale, bytes);
    }
  }
  for (const link of links) {
    if (!link.target.entry.headings.some((heading) => heading.id === link.anchor)) {
      throw new Error(`content.unknown-anchor ${link.file}:${link.anchor}`);
    }
  }
  return { diagnostics, bodies, text };
}

async function readDocument({ file, absoluteRoot, rootDir, source, collection, enabled, now, authors, tags, allowedImageHosts }: {
  file: string; absoluteRoot: string; rootDir: string; source: ContentSourceConfig; collection: "blog" | "docs";
  enabled: boolean; now: Date; authors: string[]; tags: string[]; allowedImageHosts: readonly string[];
}): Promise<Document> {
  const relative = path.relative(absoluteRoot, file).split(path.sep).join("/");
  const [locale, ...parts] = relative.split("/");
  if (!isKnownLocale(locale) || parts.length === 0) {
    throw new Error(`content.invalid-locale ${path.relative(rootDir, file)}:1:1`);
  }
  const stat = await lstat(file);
  if (stat.size > limits.sourceBytes) {
    throw new Error(`content.source-limit ${path.relative(rootDir, file)}:1:1`);
  }
  const sourceText = new TextDecoder("utf-8", { fatal: true }).decode(await readFile(file));
  const frontmatter = readFrontmatter({ source: sourceText, file: path.relative(rootDir, file) });
  validateMetadata({ frontmatter, collection, now, file, authors, tags, allowedImageHosts });
  const slug = frontmatter.slug ?? parts.join("/").replace(/\.mdx?$/, "");
  const pathname = validateContentSlug({ slug, source, collection });
  return {
    file, source: sourceText, sourceConfig: source, pathname,
    public: enabled && frontmatter.status === "published" && ENABLED_LOCALES.includes(locale),
    entry: { sourceId: source.id, collection, id: frontmatter.id, locale, slug, frontmatter,
      headings: [], contentPresence: "unknown", bodyToken: `${source.id}:${collection}:${locale}:${frontmatter.id}` },
  };
}

function claimDocument({ document, identities, routes }: { document: Document; identities: Set<string>; routes: Set<string> }) {
  const { entry, file } = document;
  if (entry.frontmatter.aliases.some((alias) => alias.id === entry.id || alias.slug === entry.slug)) {
    throw new Error(`content.self-alias ${file}`);
  }
  for (const item of [{ id: entry.id, slug: entry.slug }, ...entry.frontmatter.aliases]) {
    const identity = JSON.stringify([entry.sourceId, entry.collection, entry.locale, item.id]);
    if (identities.has(identity)) {
      throw new Error(`content.duplicate-id ${file}:${item.id}`);
    }
    identities.add(identity);
    const pathname = validateContentSlug({ slug: item.slug, source: document.sourceConfig, collection: entry.collection });
    if (document.public) {
      claimRoute({ locale: entry.locale, pathname, routes, file });
    }
  }
}

async function readRegistry(file: string): Promise<unknown> {
  try {
    const stat = await lstat(file);
    if (!stat.isFile() || stat.isSymbolicLink() || stat.size > limits.sourceBytes) {
      throw new Error(`content.invalid-registry ${file}`);
    }
    return JSON.parse(await readFile(file, "utf8"));
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "ENOENT") {
      return [];
    }
    throw error;
  }
}

function assertUnique({ values, file }: { values: string[]; file: string }) {
  if (new Set(values).size !== values.length) {
    throw new Error(`content.duplicate-registry-id ${file}`);
  }
}

function claimRoute({ locale, pathname, routes, file }: { locale: Locale; pathname: string; routes: Set<string>; file: string }) {
  const key = JSON.stringify([locale, pathname]);
  if (routes.has(key)) {
    throw new Error(`content.route-conflict ${file}:${pathname}`);
  }
  routes.add(key);
}

function validateMetadata({ frontmatter, collection, now, file, authors, tags, allowedImageHosts }: {
  frontmatter: FileContentFrontmatter; collection: "blog" | "docs"; now: Date; file: string;
  authors: string[]; tags: string[]; allowedImageHosts: readonly string[];
}) {
  validateMetadataDates({ frontmatter, collection, now, file });
  validateMetadataRegistry({ frontmatter, collection, file, authors, tags });
  for (const image of [frontmatter.cover, frontmatter.seo.socialImage]) {
    if (image) {
      validateContentImage({ url: image.url, allowedImageHosts });
    }
  }
  if (frontmatter.seo.canonical && !isHttpsUrl(frontmatter.seo.canonical.url)) {
    throw new Error(`content.invalid-canonical ${file}`);
  }
}

function validateMetadataDates({ frontmatter, collection, now, file }: {
  frontmatter: FileContentFrontmatter; collection: "blog" | "docs"; now: Date; file: string;
}): void {
  if ((collection === "blog" && frontmatter.status === "published" && !frontmatter.publishedAt) ||
    (frontmatter.status === "published" && frontmatter.publishedAt && Date.parse(frontmatter.publishedAt) > now.getTime()) ||
    (frontmatter.modifiedAt && (Date.parse(frontmatter.modifiedAt) > now.getTime() || (frontmatter.publishedAt && frontmatter.modifiedAt < frontmatter.publishedAt)))) {
    throw new Error(`content.invalid-date ${file}`);
  }
}

function validateMetadataRegistry({ frontmatter, collection, file, authors, tags }: {
  frontmatter: FileContentFrontmatter; collection: "blog" | "docs"; file: string; authors: string[]; tags: string[];
}): void {
  if ((collection !== "blog" && (frontmatter.authors.length || frontmatter.tags.length)) ||
    frontmatter.authors.some((id) => !authors.includes(id)) || frontmatter.tags.some((id) => !tags.includes(id))) {
    throw new Error(`content.invalid-registry-reference ${file}`);
  }
  assertUnique({ values: frontmatter.authors, file });
  assertUnique({ values: frontmatter.tags, file });
}

function isHttpsUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
}

function resolveContentLink({ url, document, byFile, links }: {
  url: string; document: Document; byFile: Map<string, Document>; links: { target: Document; anchor: string; file: string }[];
}) {
  const [targetPath, fragment] = url.split("#");
  if (!url.startsWith("#") && (!/\.mdx?$/.test(targetPath) || /^[a-z][a-z\d+.-]*:|^\//i.test(targetPath))) {
    return url;
  }
  const target = targetPath ? byFile.get(path.resolve(path.dirname(document.file), targetPath)) : document;
  if (!target || (document.public && !target.public)) {
    throw new Error(`content.invalid-file-link ${document.file}:${url}`);
  }
  const anchor = fragment ? decodeURIComponent(fragment) : "";
  if (anchor) {
    links.push({ target, anchor, file: document.file });
  }
  return `${targetPath ? localizedPathname({ pathname: target.pathname, locale: target.entry.locale }) : ""}${fragment ? `#${fragment}` : ""}`;
}
