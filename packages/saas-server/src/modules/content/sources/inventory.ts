/** @aiPurpose Collect selected content sources under one authorized, shared inventory budget. */
import "server-only";

import { SEO_SOURCE_CONCURRENCY } from "@xsaas/app/config/constants/seo.ts";
import { isEnabledLocale } from "@xsaas/app/config/i18n/config.ts";
import { mapInBatches } from "@xsaas/saas-server/runtime/utils/async/map-in-batches.ts";
import { retainContentData, selectContentBudgetState } from "./budget";
import { validateContentConfig } from "../configuration";
import type { ContentDependencies } from "../ports";
import type { ContentCollection, ContentInventory, ContentSourceConfig, ContentSummary } from "../contracts";
import type { FileContentEntry, FileContentDiagnostic } from "../file-types";
import { fileContentAliasFacts, fileContentSummary } from "./mdx";

/** @aiPurpose Read a bounded source inventory. @aiUsage Admin requests authorize before diagnostics or provider access. */
export async function collectContentInventory({ collection, sourceId, audience, deadlineAt, dependencies }: {
  dependencies: ContentDependencies; collection?: ContentCollection; sourceId?: string; audience: "public" | "admin"; deadlineAt: number;
}): Promise<ContentInventory> {
  const { config: contentConfig, cmsEnabled, files, cms, requireAdmin, now } = dependencies;
  if (audience === "admin") {
    await requireAdmin();
  }
  const result: ContentInventory = {
    items: [], extraPages: [], sources: [], locators: [], diagnostics: [], cms: new Map(),
    configurationRevision: files.manifest.release, contentRelease: files.manifest.release,
    budget: { deadlineAt, bytes: 0, candidates: 0, now },
  };
  const errors = validateContentConfig({ config: contentConfig, cmsEnabled });
  const selected = Object.entries(contentConfig.collections).flatMap(([name, value]) =>
    (!collection || collection === name) ? value.sources.filter((source) => !sourceId || source.id === sourceId).map((source) => ({ collection: name as ContentCollection, config: value, source })) : []
  );
  if (errors.length > 0) {
    result.sources = selected.map(({ source }) => ({ sourceId: source.id, state: "configuration-error", failureCode: "configuration-conflict" }));
    return result;
  }
  const fileEntries = audience === "admin" && selected.some(({ config, source }) => config.enabled && source.kind === "mdx")
    ? await files.readDiagnostics()
    : files.manifest.entries;
  await mapInBatches({ items: selected, batchSize: SEO_SOURCE_CONCURRENCY, fn: async ({ collection: name, config, source }) => {
    if (!config.enabled) {
      result.sources.push({ sourceId: source.id, state: "disabled", disabledReason: "unselected" });
      return;
    }
    if (source.kind === "cms") {
      await collectCmsInventory({ collection: name, source });
      return;
    }
    collectFileInventory({ collection: name, source });
  } });
  if (result.budget.diagnostic) {
    result.diagnostics.push({ code: result.budget.diagnostic });
  }
  return result;

  async function collectCmsInventory({ collection, source }: { collection: ContentCollection; source: ContentSourceConfig }): Promise<void> {
    const data = await cms.collect({ collection, source, audience, budget: result.budget });
    result.items.push(...data.items);
    for (const page of data.groups) {
      if (retainContentData({ budget: result.budget, value: page, candidates: 1 })) {
        result.extraPages.push(page);
      }
    }
    result.sources.push(data.state);
    if (data.basis) {
      result.cms.set(source.id, data.basis);
    }
    if (audience === "admin") {
      for (const item of data.items) {
        const locator = { candidate: item.facts.candidate, editorPath: `/admin/cms/${collection}/${encodeURIComponent(item.facts.candidate.source.recordId)}` };
        if (retainContentData({ budget: result.budget, value: locator })) {
          result.locators.push(locator);
        }
      }
    }
  }

  function collectFileInventory({ collection, source }: { collection: ContentCollection; source: ContentSourceConfig }): void {
    for (const entry of fileEntries) {
      if (entry.sourceId !== source.id || entry.collection !== collection || !isEnabledLocale(entry.locale)) {
        continue;
      }
      const item = fileContentSummary({ entry, source, manifest: files.manifest });
      if (retainContentData({ budget: result.budget, value: item, candidates: 1 })) {
        result.items.push(item);
      }
      for (const page of fileContentAliasFacts({ entry, source, manifest: files.manifest })) {
        if (retainContentData({ budget: result.budget, value: page, candidates: 1 })) {
          result.extraPages.push(page);
        }
      }
      retainFileLocator({ entry, item });
    }
    result.sources.push({ ...selectContentBudgetState({ budget: result.budget, sourceId: source.id }), revision: files.manifest.release });
  }

  function retainFileLocator({ entry, item }: { entry: FileContentEntry | FileContentDiagnostic; item: ContentSummary }): void {
    if (audience === "admin" && "repositoryPath" in entry && typeof entry.repositoryPath === "string") {
      const locator = { candidate: item.facts.candidate, repositoryPath: entry.repositoryPath };
      if (retainContentData({ budget: result.budget, value: locator })) {
        result.locators.push(locator);
      }
    }
  }
}

