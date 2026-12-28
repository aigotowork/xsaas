/** @aiPurpose Read one authorized content basis and reuse it for SEO directory consumers. */
import "server-only";

import { cache } from "react";
import { SEO_DIRECTORY_DEADLINE_MS, SEO_DIRECTORY_MAX_CANDIDATES, SEO_DIRECTORY_MAX_LIGHTWEIGHT_BYTES } from "@xsaas/app/config/constants/seo.ts";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import type { ContentPageFactsResult } from "@xsaas/saas-server/modules/content/contracts.ts";
import type { SeoPageDependencies } from "./ports";
import { z } from "@xsaas/saas-server/contracts/validation.ts";
import { adminSourceLocatorSchema, candidateRefSchema } from "@xsaas/saas-server/modules/seo/schemas/seo.schema.ts";
import { resolveDirectorySeo, resolvePageSeo } from "../policy/resolve";
import type { SeoContext, SeoResolution } from "../policy/contracts";
import { assemblePageDirectory, selectAdminInventory, selectAdminPage, selectAdminPathChildren } from "./directory";
import { candidateRefKey, pageKeyKey } from "./identity";
import type { AdminDirectoryBasis, AdminInventoryResult, AdminInventoryRow, AdminPathChildrenResult, AdminSourceLocator, CandidateRef, DirectoryDiagnostic, DirectorySnapshot, InventoryQuery, PageFacts, SeoPageService } from "./contracts";

export function createSeoPageService({ readContentFacts: collectFacts, requireAdmin, now, settings, readDefaultDescription }: SeoPageDependencies): SeoPageService {
  const { siteName: SITE_NAME, siteUrl: SITE_URL, indexingEnabled: SEO_INDEXING_ENABLED, defaultLocale: DEFAULT_LOCALE, enabledLocales: ENABLED_LOCALES } = settings;

  /** @aiUsage Server-only full basis; authorize before reading any source or its diagnostics. */
  async function readAdminDirectoryBasis(): Promise<AdminDirectoryBasis> {
    await requireAdmin();
    return readAdminBasisOnce();
  }

  /** @aiUsage Retrieve a bounded page window after source-level collection and global filtering. */
  async function readAdminInventory({ query }: { query: InventoryQuery }): Promise<AdminInventoryResult> {
    return selectAdminInventory({ basis: await readAdminDirectoryBasis(), query });
  }

  /** @aiUsage Read immediate path children with counts from all collected candidates. */
  async function readAdminPathChildren({ parentPath, query }: { parentPath: string; query: InventoryQuery }): Promise<AdminPathChildrenResult> {
    return selectAdminPathChildren({ basis: await readAdminDirectoryBasis(), parentPath, query });
  }

  /** @aiUsage Locate unmapped candidates by their source identity, never by a mutable pathname. */
  async function readAdminPage({ candidate }: { candidate: CandidateRef }): Promise<AdminInventoryRow | null> {
    const validated = candidateRefSchema.parse(candidate);
    const basis = await readAdminDirectoryBasis();
    return selectAdminPage({ basis, candidate: validated });
  }

  /** @aiUsage Supply sitemap/discovery with only public facts and their matching policy basis. */
  async function readPublicDirectoryBasis(): Promise<{ directory: DirectorySnapshot; context: SeoContext; llmsExcludedCandidates: readonly CandidateRef[] }> {
    return readPublicBasisOnce();
  }

  /** @aiUsage Resolve a route's existing ContentRead without enumerating the site again. */
  async function resolveContentPageSeo({ page, group }: { page: PageFacts; group: readonly PageFacts[] }): Promise<SeoResolution> {
    const context = await createSeoContext({
      pages: group, locale: page.candidate.contentLocale,
      evaluatedAt: new Date(now()).toISOString(),
    });
    return resolvePageSeo({ page, group, context });
  }

  const readAdminBasisOnce = cache(async (): Promise<AdminDirectoryBasis> => {
    const { directory, context, locators, deadlineAt } = await readBasis("admin");
    const locatorsByCandidate = new Map<string, AdminSourceLocator>();
    for (const locator of locators) {
      const parsed = adminSourceLocatorSchema.safeParse(locator);
      if (parsed.success) {
        locatorsByCandidate.set(candidateRefKey(parsed.data.candidate), parsed.data);
      } else {
        markIncomplete({ directory, code: "directory.invalid_facts" });
      }
    }
    const resolutions = now() < deadlineAt ? resolveDirectorySeo({ pages: directory.pages, context }) : [];
    const conflictsByCandidate = new Map<string, typeof directory.conflicts>();
    for (const conflict of directory.conflicts) {
      for (const candidate of conflict.candidates) {
        const key = candidateRefKey(candidate);
        conflictsByCandidate.set(key, [...(conflictsByCandidate.get(key) ?? []), conflict]);
      }
    }
    const rows: AdminInventoryRow[] = [];
    const encoder = new TextEncoder();
    let bytes = encoder.encode(JSON.stringify({ context, sources: directory.sources, conflicts: directory.conflicts, diagnostics: directory.diagnostics })).byteLength;
    for (const [index, page] of directory.pages.entries()) {
      if (now() >= deadlineAt) {
        markIncomplete({ directory, code: "directory.deadline_exceeded" });
        break;
      }
      const key = candidateRefKey(page.candidate);
      const row: AdminInventoryRow = { page, seo: resolutions[index], locator: locatorsByCandidate.get(key), conflicts: conflictsByCandidate.get(key) ?? [] };
      bytes += encoder.encode(JSON.stringify(row)).byteLength;
      if (bytes > SEO_DIRECTORY_MAX_LIGHTWEIGHT_BYTES) {
        markIncomplete({ directory, code: "directory.byte_budget_exceeded" });
        break;
      }
      rows.push(row);
    }
    directory.pages = rows.map((row) => row.page);
    return { directory, context, rows };
  });

  const readPublicBasisOnce = cache(async () => {
    const { directory, context, llmsExcludedCandidates } = await readBasis("public");
    return { directory, context, llmsExcludedCandidates };
  });

  async function readBasis(audience: "public" | "admin") {
    const collectedAt = new Date(now()).toISOString();
    const deadlineAt = now() + SEO_DIRECTORY_DEADLINE_MS;
    const result = await readContentFacts({ audience, deadlineAt });
    const directory = assemblePageDirectory({ ...result, collectedAt, audience, deadlineAt, now });
    const context = await createSeoContext({ pages: directory.pages, evaluatedAt: collectedAt, directory });
    const llmsExclusions = (z.array(candidateRefSchema).max(SEO_DIRECTORY_MAX_CANDIDATES)).safeParse(result.llmsExcludedCandidates ?? []);
    const llmsExcludedCandidates = llmsExclusions.success ? llmsExclusions.data : [];
    if (!llmsExclusions.success) {
      markIncomplete({ directory, code: "directory.invalid_facts" });
    }
    if (audience === "public") {
      const encoder = new TextEncoder();
      let bytes = encoder.encode(JSON.stringify({ context, sources: directory.sources, conflicts: directory.conflicts, diagnostics: directory.diagnostics, llmsExcludedCandidates })).byteLength;
      for (const page of directory.pages) {
        bytes += encoder.encode(JSON.stringify(page)).byteLength;
        if (bytes > SEO_DIRECTORY_MAX_LIGHTWEIGHT_BYTES) {
          markIncomplete({ directory, code: "directory.byte_budget_exceeded" });
          break;
        }
      }
    }
    if (now() >= deadlineAt) {
      markIncomplete({ directory, code: "directory.deadline_exceeded" });
    }
    return { directory, context, locators: audience === "admin" ? result.locators : [], llmsExcludedCandidates, deadlineAt };
  }

  function markIncomplete({ directory, code }: { directory: DirectorySnapshot; code: DirectoryDiagnostic["code"] }): void {
    directory.completeness = "incomplete";
    if (!directory.diagnostics.some((diagnostic) => diagnostic.code === code)) {
      directory.diagnostics = [...directory.diagnostics, { code }];
    }
  }

  async function readContentFacts({ audience, deadlineAt }: { audience: "public" | "admin"; deadlineAt: number }): Promise<ContentPageFactsResult> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const deadline = Symbol("directory-deadline");
    try {
      return await Promise.race([
        collectFacts({ audience, deadlineAt }),
        new Promise<never>((__, reject) => {
          timer = setTimeout(() => reject(deadline), Math.max(0, deadlineAt - now()));
        }),
      ]);
    } catch (error) {
      return {
        pages: [], locators: [], configurationRevision: "unavailable", contentRelease: "unavailable",
        sources: [{ sourceId: "content", state: "failed", failureCode: error === deadline ? "deadline-exceeded" : "unavailable" }],
        diagnostics: error === deadline ? [{ code: "directory.deadline_exceeded" }] : [],
      };
    } finally {
      clearTimeout(timer);
    }
  }

  async function createSeoContext({ pages, evaluatedAt, locale = DEFAULT_LOCALE, directory }: {
    pages: readonly PageFacts[]; evaluatedAt: string; locale?: Locale; directory?: DirectorySnapshot;
  }): Promise<SeoContext> {
    const description = await readDefaultDescription({ locale });
    const enabledSources = new Map(pages.map((page) => [page.candidate.source.sourceId, true]));
    for (const source of directory?.sources ?? []) {
      enabledSources.set(source.sourceId, source.state === "complete");
    }
    return {
      canonicalSiteUrl: SITE_URL,
      evaluatedAt,
      environment: SEO_INDEXING_ENABLED ? "production" : "preview",
      productionIndexingEnabled: SEO_INDEXING_ENABLED,
      enabledLocales: ENABLED_LOCALES,
      defaultLocale: DEFAULT_LOCALE,
      sources: Array.from(enabledSources, ([sourceId, enabled]) => ({ sourceId, enabled })),
      conflictedKeys: Array.from(new Map(directory?.conflicts.map((conflict) => [pageKeyKey(conflict.key), conflict.key])).values()),
      collections: settings.collections,
      defaults: { siteName: SITE_NAME, titleTemplate: `%s - ${SITE_NAME}`, title: SITE_NAME, description },
    };
  }

  return { readAdminDirectoryBasis, readAdminInventory, readAdminPathChildren, readAdminPage, readPublicDirectoryBasis, resolveContentPageSeo };
}
