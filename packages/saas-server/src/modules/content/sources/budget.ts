import { SEO_DIRECTORY_MAX_CANDIDATES, SEO_DIRECTORY_MAX_LIGHTWEIGHT_BYTES } from "@xsaas/app/config/constants/seo.ts";
import type { SourceReadState } from "@xsaas/saas-server/modules/seo/pages/contracts.ts";

import type { ContentBudget } from "../contracts";
export type { ContentBudget } from "../contracts";

export function retainContentData({ budget, value, candidates = 0 }: { budget: ContentBudget; value: unknown; candidates?: number }): boolean {
  if (budget.diagnostic) {
    return false;
  }
  budget.bytes += new TextEncoder().encode(JSON.stringify(value)).byteLength;
  budget.candidates += candidates;
  budget.diagnostic = budget.now() >= budget.deadlineAt ? "directory.deadline_exceeded"
    : budget.bytes > SEO_DIRECTORY_MAX_LIGHTWEIGHT_BYTES ? "directory.byte_budget_exceeded"
      : budget.candidates > SEO_DIRECTORY_MAX_CANDIDATES ? "directory.candidate_limit_exceeded" : undefined;
  return !budget.diagnostic;
}

export function selectContentBudgetState({ budget, sourceId }: { budget: ContentBudget; sourceId: string }): SourceReadState {
  if (!budget.diagnostic) {
    return { sourceId, state: "complete" };
  }
  return { sourceId, state: "failed", failureCode: budget.diagnostic === "directory.deadline_exceeded" ? "deadline-exceeded" : "limit-exceeded" };
}
