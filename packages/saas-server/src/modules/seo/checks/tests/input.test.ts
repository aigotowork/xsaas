/** @aiPurpose Verify frozen identities, partial projections, validation and retained rule counts. */
import { describe, expect, test, vi } from "vitest";
import { parseSeoCheckInput } from "@xsaas/saas-server/modules/seo/schemas/seo-check.schema.ts";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import { createSeoCheckInput, selectSeoCheckPages, compareSeoCheckBasis } from "../input";
import { evaluateSeoRules, finalizeSeoCheckReport } from "../rules";
import { SEO_CHECK_REPORT_MAX_ISSUES, SEO_CHECK_REPORT_MAX_BYTES, type SeoCheckIssue } from "../contracts";
import { makeInput, makePage, makeSnapshot, TEST_CONTEXT } from "./fixtures";

vi.mock("server-only", () => ({}));

describe("frozen SEO check input", () => {
  test("references real core resolutions, preserves full basis and validates paired identities", () => {
    const input = makeInput();
    expect(parseSeoCheckInput(JSON.parse(JSON.stringify(input)))).toEqual(input);
    expect(input.scope.kind).toBe("whole-directory");
    expect(() => parseSeoCheckInput({ ...input, resolutions: [] })).toThrow("CHECK_INPUT_INVALID");
    expect(() => parseSeoCheckInput({ ...input, pages: [input.pages[0], input.pages[0]], resolutions: [input.resolutions[0], input.resolutions[0]] })).toThrow("CHECK_INPUT_INVALID");
  });

  test("keeps selection honest and never regenerates a complete directory from a page window", () => {
    const snapshot = makeSnapshot();
    snapshot.completeness = "incomplete";
    const input = createSeoCheckInput({ snapshot, resolutions: makeInput().resolutions, context: TEST_CONTEXT, selection: { pages: [{ pathname: "/missing", locale: DEFAULT_LOCALE }] } });
    expect(input.pages).toEqual([]);
    expect(input.scope).toEqual({ kind: "selection", total: { state: "unknown", observed: 1, reason: "incomplete" }, omissions: ["target-unavailable"] });
    expect(evaluateSeoRules({ now: Date.now, input }).execution).toBe("partial");
  });

  test("cursor belongs to a single frozen input and cannot combine with explicit identities", () => {
    const page = makePage();
    const second = makePage({ candidate: { ...page.candidate, source: { ...page.candidate.source, recordId: "second" } } });
    const input = makeInput([page, second]);
    const selected = selectSeoCheckPages({ pages: input.pages, inputId: input.inputId, selection: { limit: 1 } });
    expect(selectSeoCheckPages({ pages: input.pages, inputId: input.inputId, selection: { cursor: selected.nextCursor } }).pages).toEqual([second]);
    expect(() => selectSeoCheckPages({ pages: input.pages, inputId: "changed", selection: { cursor: selected.nextCursor } })).toThrow("CHECK_INPUT_STALE");
    expect(() => selectSeoCheckPages({ pages: input.pages, inputId: input.inputId, selection: { cursor: selected.nextCursor, candidates: [second.candidate] } })).toThrow("CHECK_INPUT_STALE");
  });

  test("read time is not a revision; changed, unknown and expired bases remain distinct", () => {
    const basis = makeInput().basis;
    const compare = (currentBasis = basis) => compareSeoCheckBasis({ reportBasis: basis, currentBasis, now: new Date(TEST_CONTEXT.evaluatedAt) });
    expect(compare().state).toBe("current");
    expect(compare({ ...basis, directoryBasis: { ...basis.directoryBasis, collectedAt: "2026-11-01T00:00:01.000Z" } }).state).toBe("current");
    expect(compare({ ...basis, directoryBasis: { ...basis.directoryBasis, sources: [...basis.directoryBasis.sources, { sourceId: "new", state: "complete" }] } }).state).toBe("stale");
    expect(compare({ ...basis, directoryBasis: { ...basis.directoryBasis, sources: [{ sourceId: "fixture", state: "complete" }] } }).state).toBe("unverified");
    expect(compareSeoCheckBasis({ reportBasis: basis, currentBasis: basis, now: new Date("2026-11-01T00:16:00.000Z") }).state).toBe("stale");
  });

  test("retains full severity counts across detail truncation and later HTTP issues", () => {
    const base = evaluateSeoRules({ now: Date.now, input: makeInput() });
    const issue: SeoCheckIssue = { ruleId: "fixture", level: "error", targetId: "fixture", observationIds: [] };
    const first = finalizeSeoCheckReport({ now: Date.now, report: { ...base, issues: Array.from({ length: SEO_CHECK_REPORT_MAX_ISSUES + 20 }, () => issue) } });
    const second = finalizeSeoCheckReport({ now: Date.now, report: { ...first, issues: [...first.issues, { ...issue, level: "warning" }] }, previousReport: first });
    expect(second.issueCounts).toMatchObject({ error: SEO_CHECK_REPORT_MAX_ISSUES + 20, warning: 1 });
    expect(second.issues).toHaveLength(SEO_CHECK_REPORT_MAX_ISSUES);
    expect(second.coverage.truncated).toBe(true);
  });

  test("caps bytes while retaining complete counters for omitted detail", () => {
    const base = evaluateSeoRules({ now: Date.now, input: makeInput() });
    const issue: SeoCheckIssue = { ruleId: "fixture", level: "error", targetId: "fixture", expected: "界".repeat(2048), actual: "界".repeat(2048), observationIds: [] };
    const first = finalizeSeoCheckReport({ now: Date.now, report: { ...base, issues: Array.from({ length: 300 }, () => issue) } });
    expect(new TextEncoder().encode(JSON.stringify(first)).byteLength).toBeLessThanOrEqual(SEO_CHECK_REPORT_MAX_BYTES);
    expect(first.issueCounts.error).toBe(300);
    const second = finalizeSeoCheckReport({ now: Date.now, report: { ...first, issues: [...first.issues, { ...issue, level: "warning" }] }, previousReport: first });
    expect(second.issueCounts).toMatchObject({ error: 300, warning: 1 });
  });
});
