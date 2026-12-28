/** @aiPurpose Confine content discovery to declared product roots and unambiguous public slugs. */
import { lstat, readdir, realpath } from "node:fs/promises";
import type { Dirent } from "node:fs";
import path from "node:path";
import type { ContentSourceConfig } from "@xsaas/saas-server/modules/content/contracts.ts";
import { fileContentSlugSchema } from "@xsaas/saas-server/modules/content/schemas/frontmatter.ts";
import { isCmsImageSource } from "@xsaas/saas-server/modules/cms/media/image-source.ts";
import { isContentPathAllowed } from "@xsaas/saas-server/modules/content/topology/index.ts";

const FORBIDDEN_ROOTS = new Set(["docs", ".controller", ".agent-guides", ".git", ".agents", ".codex", ".hcom", "node_modules", "dist", "build", "out", "worker", "worker-dist", "src", "tools", "tests", "tmp"]);
const FORBIDDEN_DIRECTORIES = new Set(["node_modules", "dist", "build", "out", "worker", "worker-dist"]);
const IMAGE_BASE = "https://file-content.invalid";

/** @aiPurpose Discover only product Markdown. @aiUsage The caller supplies one configured MDX root. */
export async function discoverContentFiles({ rootDir, root }: { rootDir: string; root: string }): Promise<string[]> {
  validateDiscoveryRoot(root);
  const project = await realpath(rootDir);
  const absolute = path.resolve(project, root);
  await assertRootAncestors({ project, root });
  try {
    await lstat(absolute);
  } catch (error) {
    if (isMissingPath(error)) {
      return [];
    }
    throw error;
  }
  return scanContentRoot({ project, absolute });
}

function validateDiscoveryRoot(root: string): void {
  if (path.isAbsolute(root) || root.includes("\\") || FORBIDDEN_ROOTS.has(root.split("/")[0]) || root.split("/").some((part) => !part || part === "." || part === ".." || part.startsWith(".") || FORBIDDEN_DIRECTORIES.has(part))) {
    throw new Error(`content.invalid-root ${root}`);
  }
}

async function assertRootAncestors({ project, root }: { project: string; root: string }): Promise<void> {
  let ancestor = project;
  for (const segment of root.split("/")) {
    ancestor = path.join(ancestor, segment);
    try {
      if ((await lstat(ancestor)).isSymbolicLink()) {
        throw new Error(`content.symlink ${path.relative(project, ancestor)}`);
      }
    } catch (error) {
      if (!isMissingPath(error)) {
        throw error;
      }
    }
  }
}

function isMissingPath(error: unknown): boolean {
  return !!error && typeof error === "object" && "code" in error && error.code === "ENOENT";
}

async function scanContentRoot({ project, absolute }: { project: string; absolute: string }): Promise<string[]> {
  const files: string[] = [];
  const queue = [absolute];
  while (queue.length) {
    const directory = queue.pop()!;
    const actual = await realpath(directory);
    if (!isWithin({ root: project, file: actual }) || (await lstat(directory)).isSymbolicLink()) {
      throw new Error(`content.symlink ${path.relative(project, directory)}`);
    }
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      collectDiscoveredEntry({ entry, directory, project, queue, files });
    }
  }
  return files.sort();
}

function collectDiscoveredEntry({ entry, directory, project, queue, files }: {
  entry: Dirent; directory: string; project: string; queue: string[]; files: string[];
}): void {
  const file = path.join(directory, entry.name);
  if (entry.isSymbolicLink()) {
    throw new Error(`content.symlink ${path.relative(project, file)}`);
  }
  if (entry.isDirectory()) {
    if (entry.name.startsWith(".") || FORBIDDEN_DIRECTORIES.has(entry.name)) {
      throw new Error(`content.forbidden-directory ${path.relative(project, file)}`);
    }
    queue.push(file);
  } else if (/\.mdx?$/.test(entry.name) && entry.name.toLowerCase() !== "readme.md") {
    files.push(file);
  }
}

/** @aiPurpose Enforce source partitions and preserved application paths. @aiUsage Validate canonical and alias slugs identically. */
export function validateContentSlug({ slug, source, collection }: { slug: string; source: ContentSourceConfig; collection: "blog" | "docs" }) {
  fileContentSlugSchema.parse(slug);
  const pathname = collection === "blog" ? `/blog/${slug}` : `${source.mount ?? "/docs"}/${slug}`;
  if (!isContentPathAllowed({ collection, source, pathname })) {
    throw new Error(`content.reserved-slug ${source.id}:${slug}`);
  }
  return pathname;
}

/** @aiPurpose Require independently deployable static or approved HTTPS images. @aiUsage Also validates public registry avatars. */
export function validateContentImage({ url, allowedImageHosts }: { url: string; allowedImageHosts: readonly string[] }) {
  const resolved = new URL(url, IMAGE_BASE);
  const staticPath = url.startsWith("/") && !url.startsWith("//") && !/[\\%]/.test(url);
  if (isCmsImageSource({ source: url, base: IMAGE_BASE }) || (!staticPath && !(resolved.protocol === "https:" && !resolved.username && !resolved.password && allowedImageHosts.includes(resolved.hostname)))) {
    throw new Error(`content.invalid-image ${url}`);
  }
}

function isWithin({ root, file }: { root: string; file: string }) {
  const relative = path.relative(root, file);
  return relative.length > 0 && !relative.startsWith(`..${path.sep}`) && relative !== ".." && !path.isAbsolute(relative);
}
