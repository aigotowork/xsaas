import { expect, test } from "vitest";
import { SEO_DIRECTORY_MAX_CANDIDATES, SEO_DIRECTORY_MAX_LIGHTWEIGHT_BYTES } from "@xsaas/app/config/constants/seo.ts";
import { retainContentData, selectContentBudgetState, type ContentBudget } from "./budget";

test("counts UTF-8 data and all retained derived candidates against one budget", () => {
  const budget: ContentBudget = { deadlineAt: Date.now() + 1000, now: Date.now, bytes: SEO_DIRECTORY_MAX_LIGHTWEIGHT_BYTES - 4, candidates: 0 };
  expect(selectContentBudgetState({ budget, sourceId: "source" })).toEqual({ sourceId: "source", state: "complete" });
  expect(retainContentData({ budget, value: "汉" })).toBe(false);
  expect(budget.diagnostic).toBe("directory.byte_budget_exceeded");
  expect(selectContentBudgetState({ budget, sourceId: "source" })).toEqual({ sourceId: "source", state: "failed", failureCode: "limit-exceeded" });
  const candidates: ContentBudget = { deadlineAt: Date.now() + 1000, now: Date.now, bytes: 0, candidates: SEO_DIRECTORY_MAX_CANDIDATES };
  expect(retainContentData({ budget: candidates, value: {}, candidates: 1 })).toBe(false);
  expect(candidates.diagnostic).toBe("directory.candidate_limit_exceeded");
  expect(selectContentBudgetState({ budget: candidates, sourceId: "source" })).toEqual({ sourceId: "source", state: "failed", failureCode: "limit-exceeded" });
});

test("a deadline failure remains failed even if later batches return", () => {
  const budget: ContentBudget = { deadlineAt: Date.now() - 1, now: Date.now, bytes: 0, candidates: 0 };
  expect(retainContentData({ budget, value: [] })).toBe(false);
  budget.deadlineAt = Date.now() + 1000;
  expect(retainContentData({ budget, value: [] })).toBe(false);
  expect(budget.diagnostic).toBe("directory.deadline_exceeded");
  expect(selectContentBudgetState({ budget, sourceId: "source" })).toEqual({ sourceId: "source", state: "failed", failureCode: "deadline-exceeded" });
});
