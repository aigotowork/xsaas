/** @aiPurpose Define serializable file artifacts without importing Node or compilers at runtime. */
import type { ComponentType } from "react";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import type { FileContentFrontmatter } from "@xsaas/saas-server/modules/content/schemas/frontmatter.ts";
import type { FileContentAuthor, FileContentTag } from "@xsaas/saas-server/modules/content/schemas/registry.ts";
import type { ContentHeading, ContentSourceConfig } from "./contracts";


export interface FileContentEntry {
  sourceId: string;
  collection: "blog" | "docs";
  id: string;
  locale: Locale;
  slug: string;
  frontmatter: FileContentFrontmatter;
  headings: readonly ContentHeading[];
  contentPresence: "present" | "empty" | "unknown";
  bodyToken: string;
}
export interface FileContentManifest {
  release: string;
  entries: readonly FileContentEntry[];
  registries: Readonly<Record<string, { authors: readonly FileContentAuthor[]; tags: readonly FileContentTag[] }>>;
}
export interface FileContentText { markdown: string | null; searchText: string }
export interface FileContentDiagnostic extends FileContentEntry {
  repositoryPath: string;
}
export interface FileContentBodyModule {
  default: ComponentType<{ components?: Record<string, unknown> }>;
}
export interface FileContentRouteCapabilities {
  release: string;
  partitions: readonly { collection: "blog" | "docs"; enabled: boolean; source: Pick<ContentSourceConfig, "id" | "kind" | "mount" | "slugPrefix"> }[];
  pages: readonly { locale: Locale; pathname: string; markdown: FileContentFrontmatter["discovery"]["markdown"] }[];
}
