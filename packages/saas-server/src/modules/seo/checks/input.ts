/** @aiPurpose Freeze one real directory projection without inventing a complete snapshot. */
import type { DirectorySnapshot, PageFacts } from "../pages/contracts";
import { candidateRefKey, pageKeyKey } from "../pages/identity.ts";
import type { SeoContext, SeoResolution } from "../policy/contracts";
import { SEO_CHECK_DISPLAY_MS, SEO_CHECK_INPUT_MAX_BYTES, SEO_CHECK_INPUT_MAX_PAGES, SEO_CHECK_RULES_VERSION, type SeoCheckBasis, type SeoCheckInput, type SeoCheckSelection } from "./contracts.ts";

/** @aiUsage Admit only published public route identities to the HTTP target allowlist. */
export function isSeoCheckPagePublic(page: PageFacts): boolean {
  return page.access === "public" && page.publication.state === "published" && page.kind !== "application" && page.route.state !== "unmapped";
}

/** @aiUsage Build serializable input from the same directory and its resolved rows. */
export function createSeoCheckInput({ snapshot, resolutions, context, selection }: {
  snapshot: DirectorySnapshot;
  resolutions: readonly SeoResolution[];
  context: SeoContext;
  selection?: SeoCheckSelection;
}): SeoCheckInput {
  const selected = selectSeoCheckPages({ pages: snapshot.pages, selection });
  const seoByCandidate = new Map(resolutions.map((seo) => [candidateRefKey(seo.candidate), seo]));
  const omissions = [...selected.omissions, ...(selected.nextCursor ? ["selection-limited"] : [])];
  const pages: PageFacts[] = [];
  const selectedSeo: SeoResolution[] = [];
  let bytes = 0;

  for (const page of selected.pages) {
    const seo = seoByCandidate.get(candidateRefKey(page.candidate));
    if (!seo) {
      omissions.push("resolution-unavailable");
      continue;
    }
    bytes += new TextEncoder().encode(JSON.stringify({ page, seo })).byteLength;
    if (pages.length >= SEO_CHECK_INPUT_MAX_PAGES || bytes > SEO_CHECK_INPUT_MAX_BYTES - 32_768) {
      omissions.push("input-budget-exceeded");
      break;
    }
    pages.push(page);
    selectedSeo.push(seo);
  }

  const { collectedAt, configurationRevision, contentRelease, completeness, sources, diagnostics } = snapshot;
  return {
    schemaVersion: "seo-check-input/1", inputId: crypto.randomUUID(), capturedAt: collectedAt,
    basis: {
      rulesVersion: SEO_CHECK_RULES_VERSION,
      directoryBasis: { collectedAt, configurationRevision, contentRelease, completeness, sources, diagnostics },
      environment: context.environment, canonicalSiteUrl: context.canonicalSiteUrl,
    },
    pages, resolutions: selectedSeo,
    scope: {
      kind: !selection && omissions.length === 0 && pages.length === snapshot.pages.length ? "whole-directory" : "selection",
      total: completeness === "incomplete"
        ? { state: "unknown", observed: snapshot.pages.length, reason: "incomplete" }
        : { state: "known", value: snapshot.pages.length },
      omissions: [...new Set(omissions)],
    },
  };
}

/** @aiUsage Select only identities already present in the frozen input; never accept URLs. */
export function selectSeoCheckPages({ pages, selection, inputId }: {
  pages: readonly PageFacts[];
  selection?: SeoCheckSelection;
  inputId?: string;
}): { pages: PageFacts[]; omissions: string[]; nextCursor?: string } {
  if (selection?.pages && selection.candidates) {
    throw new Error("CHECK_INPUT_INVALID");
  }
  const { selected, omissions } = selectKnownTargets({ pages, selection });
  const limit = selection?.limit ?? SEO_CHECK_INPUT_MAX_PAGES;
  if (!Number.isInteger(limit) || limit < 1 || limit > SEO_CHECK_INPUT_MAX_PAGES) {
    throw new Error("CHECK_INPUT_INVALID");
  }
  const offset = selectionOffset({ selection, inputId, total: selected.length });
  const next = offset + limit;
  return {
    pages: selected.slice(offset, next), omissions,
    ...(selected.length > next ? { nextCursor: `${inputId ?? "unfrozen"}:${next}` } : {}),
  };
}

/** @aiUsage Compare known source/deployment revisions without treating read time as a revision. */
export function compareSeoCheckBasis({ reportBasis, currentBasis, now, displayUntil }: {
  reportBasis: SeoCheckBasis;
  currentBasis: SeoCheckBasis;
  now: Date;
  displayUntil?: string;
}): { state: "current" | "stale" | "unverified"; reasons: string[] } {
  const before = reportBasis.directoryBasis;
  const after = currentBasis.directoryBasis;
  const reasons: string[] = [];
  if (reportBasis.rulesVersion !== currentBasis.rulesVersion || before.configurationRevision !== after.configurationRevision
    || before.contentRelease !== after.contentRelease || reportBasis.environment !== currentBasis.environment
    || reportBasis.canonicalSiteUrl !== currentBasis.canonicalSiteUrl) {
    reasons.push("deployment-changed");
  }
  const sourceById = new Map(after.sources.map((source) => [source.sourceId, source]));
  if (before.sources.length !== after.sources.length) {
    reasons.push("source-changed");
  }
  for (const source of before.sources) {
    const current = sourceById.get(source.sourceId);
    if (!current || source.state !== current.state || (source.revision && current.revision && source.revision !== current.revision)) {
      reasons.push("source-changed");
    }
  }
  const expiresAt = displayUntil ?? new Date(Date.parse(before.collectedAt) + SEO_CHECK_DISPLAY_MS).toISOString();
  if (now.getTime() > Date.parse(expiresAt)) {
    reasons.push("observation-aged");
  }
  if (reasons.length > 0) {
    return { state: "stale", reasons: [...new Set(reasons)] };
  }
  if (before.completeness === "incomplete" || after.completeness === "incomplete"
    || before.sources.some((source) => source.state === "complete" && (!source.revision || !sourceById.get(source.sourceId)?.revision))) {
    return { state: "unverified", reasons: ["source-revision-unknown"] };
  }
  return { state: "current", reasons: [] };
}

function selectKnownTargets({ pages, selection }: { pages: readonly PageFacts[]; selection?: SeoCheckSelection }) {
  const pageIds = selection?.pages ? new Set(selection.pages.map(pageKeyKey)) : undefined;
  const candidateIds = selection?.candidates ? new Set(selection.candidates.map(candidateRefKey)) : undefined;
  const selected = pages.filter((page) => {
    if (candidateIds) {
      return candidateIds.has(candidateRefKey(page.candidate));
    }
    if (pageIds) {
      return page.route.state !== "unmapped" && pageIds.has(pageKeyKey(page.route.key));
    }
    return true;
  });
  const omissions: string[] = [];
  if ((pageIds && selected.length < pageIds.size) || (candidateIds && selected.length < candidateIds.size)) {
    omissions.push("target-unavailable");
  }
  return { selected, omissions };
}

function selectionOffset({ selection, inputId, total }: { selection?: SeoCheckSelection; inputId?: string; total: number }): number {
  if (selection?.cursor) {
    const prefix = `${inputId}:`;
    if (!inputId || !selection.cursor.startsWith(prefix) || selection.pages || selection.candidates) {
      throw new Error("CHECK_INPUT_STALE");
    }
    const suffix = selection.cursor.slice(prefix.length);
    if (!/^\d+$/u.test(suffix)) {
      throw new Error("CHECK_INPUT_INVALID");
    }
    const offset = Number(suffix);
    if (!Number.isSafeInteger(offset) || offset > total) {
      throw new Error("CHECK_INPUT_INVALID");
    }
    return offset;
  }
  return 0;
}
