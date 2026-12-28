/** @aiPurpose Assemble bounded content, code and derived Blog facts from one source inventory. */
import "server-only";

import { ENABLED_LOCALES } from "@xsaas/app/config/i18n/config.ts";
import { SEO_DIRECTORY_MAX_CANDIDATES } from "@xsaas/app/config/constants/seo.ts";
import { collectContentInventory } from "./sources/inventory";
import type { ContentDependencies, ContentPageFactContributors } from "./ports";
import type { ContentInventory, ContentPageFactsResult } from "./contracts";
import type { PageFacts } from "@xsaas/saas-server/modules/seo/pages/contracts.ts";
import { retainContentData } from "./sources/budget";

/** @aiPurpose Collect content publication facts without concealing source failures. @aiUsage Pass the caller deadline and audience. */
export async function collectContentPageFacts({ audience, deadlineAt, dependencies }: { dependencies: ContentDependencies; audience: "public" | "admin"; deadlineAt: number }): Promise<ContentPageFactsResult> {
  const contentConfig = dependencies.config;
  const inventory = await collectContentInventory({ audience, deadlineAt, dependencies });
  const pages = [...inventory.items.map((item) => item.facts), ...inventory.extraPages];
  const llmsExcludedCandidates = inventory.items.flatMap((item) => item.discovery.llms === "exclude"
    && retainContentData({ budget: inventory.budget, value: item.facts.candidate }) ? [item.facts.candidate] : []);
  const collectCodePageFacts = dependencies.pageFacts?.collectCodePageFacts;
  await collectCodeContributorFacts({ inventory, pages, collectCodePageFacts });
  const collectBlogPageFacts = dependencies.pageFacts?.collectBlogPageFacts;
  await collectBlogContributorFacts({ inventory, pages, contentConfig, collectBlogPageFacts });
  if (inventory.budget.diagnostic && !inventory.diagnostics.some((item) => item.code === inventory.budget.diagnostic)) {
    inventory.diagnostics.push({ code: inventory.budget.diagnostic });
  }
  return {
    pages, sources: inventory.sources, locators: inventory.locators, diagnostics: inventory.diagnostics, llmsExcludedCandidates,
    configurationRevision: inventory.configurationRevision, contentRelease: inventory.contentRelease,
  };
}

async function collectCodeContributorFacts({ inventory, pages, collectCodePageFacts }: {
  inventory: ContentInventory;
  pages: PageFacts[];
  collectCodePageFacts: ContentPageFactContributors["collectCodePageFacts"];
}): Promise<void> {
  if (collectCodePageFacts) {
    for (const page of await collectCodePageFacts()) {
      if (retainContentData({ budget: inventory.budget, value: page, candidates: 1 })) {
        pages.push(page);
      }
    }
  }
  inventory.sources.push(collectCodePageFacts
    ? { sourceId: "code", state: inventory.budget.diagnostic ? "failed" : "complete" }
    : { sourceId: "code", state: "disabled", disabledReason: "unselected" });
}

async function collectBlogContributorFacts({ inventory, pages, contentConfig, collectBlogPageFacts }: {
  inventory: ContentInventory;
  pages: PageFacts[];
  contentConfig: ContentDependencies["config"];
  collectBlogPageFacts: ContentPageFactContributors["collectBlogPageFacts"];
}): Promise<void> {
  const blogReady = contentConfig.collections.blog.enabled && contentConfig.collections.blog.sources.every((source) => inventory.sources.some((state) => state.sourceId === source.id && state.state === "complete"));
  if (blogReady && collectBlogPageFacts) {
    await collectDerivedBlogFacts({ inventory, pages, collectBlogPageFacts });
  }
  inventory.sources.push(!contentConfig.collections.blog.enabled || !collectBlogPageFacts
    ? { sourceId: "blog-derived", state: "disabled", disabledReason: "unselected" }
    : { sourceId: "blog-derived", state: blogReady && !inventory.budget.diagnostic ? "complete" : "failed" });
}

async function collectDerivedBlogFacts({ inventory, pages, collectBlogPageFacts }: {
  inventory: ContentInventory;
  pages: PageFacts[];
  collectBlogPageFacts: NonNullable<ContentPageFactContributors["collectBlogPageFacts"]>;
}): Promise<void> {
  for (const locale of ENABLED_LOCALES) {
    const items = inventory.items.filter((item) => item.facts.collection === "blog" && item.facts.candidate.contentLocale === locale && item.facts.publication.state === "published");
    try {
      for (const page of await collectBlogPageFacts({ items, locale, maxPages: SEO_DIRECTORY_MAX_CANDIDATES - inventory.budget.candidates })) {
        if (retainContentData({ budget: inventory.budget, value: page, candidates: 1 })) {
          pages.push(page);
        }
      }
    } catch (error) {
      if (isCandidateLimitError(error)) {
        inventory.budget.diagnostic = "directory.candidate_limit_exceeded";
        break;
      }
      throw error;
    }
  }
}

function isCandidateLimitError(error: unknown): boolean {
  return error instanceof Error && !!error.cause && typeof error.cause === "object" && "code" in error.cause && error.cause.code === "directory.candidate_limit_exceeded";
}

