/** @aiPurpose Report core-owned diagnostics without deriving another indexing policy. */
import { candidateRefKey } from "../pages/identity";
import { SEO_CHECK_DISPLAY_MS, SEO_CHECK_REPORT_MAX_ISSUES, SEO_CHECK_REPORT_MAX_BYTES, type SeoCheckInput, type SeoCheckIssue, type SeoCheckReport, type SeoCheckSelection } from "./contracts";
import { selectSeoCheckPages } from "./input";

/** @aiUsage Evaluate one input or selected subset without source I/O. */
export function evaluateSeoRules({ input, selection, now }: { input: SeoCheckInput; selection?: SeoCheckSelection; now(): number }): SeoCheckReport {
  const selected = selectSeoCheckPages({ pages: input.pages, selection, inputId: input.inputId });
  const selectedIds = new Set(selected.pages.map((page) => candidateRefKey(page.candidate)));
  const issues: SeoCheckIssue[] = [];
  for (const seo of input.resolutions) {
    if (!selectedIds.has(candidateRefKey(seo.candidate))) {
      continue;
    }
    appendPageRuleIssues({ seo, issues });
  }
  for (const source of input.basis.directoryBasis.sources) {
    if (source.state === "failed" || source.state === "configuration-error") {
      issues.push({
        ruleId: "source.unavailable", level: source.state === "configuration-error" ? "fatal" : "unverified",
        targetId: source.sourceId, actual: source.failureCode ?? source.state, observationIds: [],
      });
    }
  }
  for (const diagnostic of input.basis.directoryBasis.diagnostics) {
    issues.push({ ruleId: diagnostic.code, level: "unverified", targetId: diagnostic.sourceId ?? "directory", observationIds: [] });
  }
  const finishedAt = new Date(now()).toISOString();
  return finalizeSeoCheckReport({
    now, report: {
      schemaVersion: "seo-check-report/1", reportId: crypto.randomUUID(), basis: input.basis,
      startedAt: finishedAt, finishedAt, displayUntil: new Date(Date.parse(finishedAt) + SEO_CHECK_DISPLAY_MS).toISOString(),
      execution: input.basis.directoryBasis.completeness === "incomplete" || selected.omissions.length > 0 || input.scope.omissions.length > 0 ? "partial" : "completed",
      issueCounts: { fatal: 0, error: 0, warning: 0, unverified: 0 }, issues, observations: [], retention: "caller-owned",
      coverage: {
        knownTargets: input.scope.total, selectedTargets: selected.pages.length,
        checkedTargets: selected.pages.length, unverifiedTargets: 0, requestsUsed: 0,
        truncated: selected.nextCursor !== undefined, nextCursor: selected.nextCursor,
        omissions: [...input.scope.omissions, ...selected.omissions],
      },
    },
  });
}

/** @aiUsage Count all issues before bounding report detail for CLI and admin callers. */
export function finalizeSeoCheckReport({ report, previousReport, now }: { report: SeoCheckReport; previousReport?: SeoCheckReport; now(): number }): SeoCheckReport {
  const issueCounts = { fatal: 0, error: 0, warning: 0, unverified: 0 };
  for (const issue of report.issues) {
    issueCounts[issue.level] += 1;
  }
  // Earlier pure-rule detail may already be capped; retain its full totals when adding HTTP issues.
  if (previousReport) {
    const retained = { fatal: 0, error: 0, warning: 0, unverified: 0 };
    for (const issue of previousReport.issues) {
      retained[issue.level] += 1;
    }
    for (const level of ["fatal", "error", "warning", "unverified"] as const) {
      issueCounts[level] += previousReport.issueCounts[level] - retained[level];
    }
  }
  const finishedAt = new Date(now()).toISOString();
  let bounded: SeoCheckReport = {
    ...report, finishedAt, displayUntil: new Date(Date.parse(finishedAt) + SEO_CHECK_DISPLAY_MS).toISOString(), issueCounts,
    issues: report.issues.slice(0, SEO_CHECK_REPORT_MAX_ISSUES),
    coverage: { ...report.coverage, truncated: report.coverage.truncated || report.issues.length > SEO_CHECK_REPORT_MAX_ISSUES },
  };
  const byteSize = () => new TextEncoder().encode(JSON.stringify(bounded)).byteLength;
  if (byteSize() > SEO_CHECK_REPORT_MAX_BYTES) {
    bounded = trimReportEvidence(bounded);
  }
  return bounded;
}

function appendPageRuleIssues({ seo, issues }: { seo: SeoCheckInput["resolutions"][number]; issues: SeoCheckIssue[] }): void {
  for (const diagnostic of seo.issues) {
    issues.push({
      ruleId: diagnostic.code, level: diagnostic.severity,
      targetId: candidateRefKey(seo.candidate), candidate: seo.candidate,
      pageKey: seo.key, observationIds: [],
    });
  }
  if (seo.includeInSitemap && !seo.indexable) {
    issues.push({
      ruleId: "policy.inconsistent", level: "fatal", targetId: candidateRefKey(seo.candidate),
      candidate: seo.candidate, pageKey: seo.key, expected: "indexable sitemap entry", actual: "noindex sitemap entry", observationIds: [],
    });
  }
}

function trimReportEvidence(report: SeoCheckReport): SeoCheckReport {
  let bounded = report;
  const byteSize = () => new TextEncoder().encode(JSON.stringify(bounded)).byteLength;
  bounded = {
    ...bounded,
    observations: bounded.observations.map(({ html: __html, ...observation }) => observation),
    ...(bounded.sitemap ? { sitemap: { ...bounded.sitemap, entries: [], entriesTruncated: true } } : {}),
    coverage: { ...bounded.coverage, truncated: true, omissions: [...bounded.coverage.omissions, "report-detail-truncated"] },
  };
  while (byteSize() > SEO_CHECK_REPORT_MAX_BYTES) {
    if (bounded.observations.length > 0) {
      bounded.observations = bounded.observations.slice(0, Math.floor(bounded.observations.length / 2));
    } else if (bounded.issues.length > 0) {
      bounded.issues = bounded.issues.slice(0, Math.floor(bounded.issues.length / 2));
    } else if (bounded.sitemap) {
      const { differences } = bounded.sitemap;
      bounded.sitemap = { ...bounded.sitemap, differences: {
        state: differences.state,
        missing: differences.missing.slice(0, Math.floor(differences.missing.length / 2)),
        unexpected: differences.unexpected.slice(0, Math.floor(differences.unexpected.length / 2)),
        duplicates: differences.duplicates.slice(0, Math.floor(differences.duplicates.length / 2)),
        mismatched: differences.mismatched.slice(0, Math.floor(differences.mismatched.length / 2)),
      } };
    }
  }
  return bounded;
}
