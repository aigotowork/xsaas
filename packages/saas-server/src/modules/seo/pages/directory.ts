/** @aiPurpose Assemble bounded page facts and derive authorized directory projections. */
import { SEO_DIRECTORY_MAX_CANDIDATES, SEO_DIRECTORY_MAX_LIGHTWEIGHT_BYTES } from "@xsaas/app/config/constants/seo.ts";
import { ENABLED_LOCALES } from "@xsaas/app/config/i18n/config.ts";
import { candidateRefSchema, inventoryQuerySchema, pageFactsSchema } from "@xsaas/saas-server/modules/seo/schemas/seo.schema.ts";
import type { AdminDirectoryBasis, AdminInventoryResult, AdminInventoryRow, AdminPathChildrenResult, CandidateRef, DirectoryBasis, DirectoryDiagnostic, DirectorySnapshot, InventoryCount, InventoryQuery, PageConflict, PageFacts, PageKey, SourceReadState } from "./contracts";
import { candidateRefKey, pageKeyKey, isPublicRouteOwner, isValidPagePathname } from "./identity";

/** @aiPurpose Locate one candidate in an already authorized directory basis without another source read. @aiUsage An incomplete basis cannot prove that a missing candidate does not exist. */
export function selectAdminPage({ basis, candidate }: { basis: AdminDirectoryBasis; candidate: CandidateRef }): AdminInventoryRow | null {
  const key = candidateRefKey(candidateRefSchema.parse(candidate));
  const row = basis.rows.find((value) => candidateRefKey(value.page.candidate) === key);
  if (row) {
    return row;
  }
  if (basis.directory.completeness === "incomplete") {
    throw new Error("SEO source unavailable", { cause: { code: "seo.source_unavailable", retryable: true, sources: basis.directory.sources } });
  }
  return null;
}

/** @aiUsage Assemble source results; a partial source never becomes a successful empty directory. */
export function assemblePageDirectory(input: {
  pages: readonly PageFacts[];
  sources: readonly SourceReadState[];
  configurationRevision: string;
  contentRelease: string;
  collectedAt: string;
  audience: "public" | "admin";
  diagnostics?: readonly DirectoryDiagnostic[];
} & ({ deadlineAt: number; now(): number } | { deadlineAt?: undefined; now?: never })): DirectorySnapshot {
  const { pages, diagnostics, owners, groups, encoder, bytes: pageBytes } = collectDirectoryPages(input);
  let bytes = pageBytes;

  const conflicts: PageConflict[] = [];
  for (const occupied of owners.values()) {
    if (new Set(occupied.map((page) => candidateRefKey(page.candidate))).size > 1) {
      addConflict({ conflicts, pages: occupied, code: "route-owner-conflict" });
    }
  }
  for (const variants of groups.values()) {
    if (variants.length > 1) {
      addConflict({ conflicts, pages: variants, code: "language-group-conflict" });
    }
  }
  const retainedConflicts: PageConflict[] = [];
  for (const conflict of conflicts) {
    bytes += encoder.encode(JSON.stringify(conflict)).byteLength;
    if (bytes > SEO_DIRECTORY_MAX_LIGHTWEIGHT_BYTES) {
      addDiagnostic({ diagnostics, diagnostic: { code: "directory.byte_budget_exceeded" } });
      break;
    }
    retainedConflicts.push(conflict);
  }
  const incomplete = diagnostics.length > 0 || input.sources.some((source) => source.state === "failed" || source.state === "configuration-error");
  return {
    collectedAt: input.collectedAt,
    configurationRevision: input.configurationRevision,
    contentRelease: input.contentRelease,
    audience: input.audience,
    completeness: incomplete ? "incomplete" : conflicts.length > 0 ? "conflicted" : "complete",
    pages,
    sources: input.sources,
    conflicts: retainedConflicts,
    diagnostics,
  };
}

/** @aiUsage Filter and count the same basis before taking a display window. */
export function selectAdminInventory({ basis, query }: { basis: AdminDirectoryBasis; query: InventoryQuery }): AdminInventoryResult {
  const validated = inventoryQuerySchema.parse(query);
  const filtered = filteredRows({ basis, query: validated });
  const count = countFor(basis.directory);
  return {
    basis: directoryBasis(basis.directory),
    rows: filtered.slice(validated.offset, validated.offset + validated.limit),
    total: count(basis.rows.length),
    filteredTotal: count(filtered.length),
    summary: {
      indexable: count(filtered.filter((row) => row.seo.indexable).length),
      inSitemap: count(filtered.filter((row) => row.seo.includeInSitemap).length),
    },
    offset: validated.offset,
    limit: validated.limit,
    hasMoreObserved: validated.offset + validated.limit < filtered.length,
  };
}

/** @aiUsage Group all matching candidates by the next path segment, then paginate nodes. */
export function selectAdminPathChildren({ basis, parentPath, query }: {
  basis: AdminDirectoryBasis; parentPath: string; query: InventoryQuery;
}): AdminPathChildrenResult {
  if (!isValidPagePathname(parentPath)) {
    throw new Error("Invalid directory parent path");
  }
  const validated = inventoryQuerySchema.parse(query);
  const rows = filteredRows({ basis, query: validated });
  const children = new Map<string, { direct: number; descendants: number; indexable: number; sitemap: number }>();
  let self = 0;
  let unassigned = 0;
  for (const row of rows) {
    if (row.page.route.state === "unmapped") {
      unassigned += 1;
      continue;
    }
    const pathname = row.page.route.key.pathname;
    if (pathname === parentPath) {
      self += 1;
      continue;
    }
    const prefix = parentPath === "/" ? "/" : `${parentPath}/`;
    if (!pathname.startsWith(prefix)) {
      continue;
    }
    const segment = pathname.slice(prefix.length).split("/")[0];
    const childPath = `${prefix}${segment}`;
    const child = children.get(childPath) ?? { direct: 0, descendants: 0, indexable: 0, sitemap: 0 };
    if (pathname === childPath) {
      child.direct += 1;
    } else {
      child.descendants += 1;
    }
    child.indexable += Number(row.seo.indexable);
    child.sitemap += Number(row.seo.includeInSitemap);
    children.set(childPath, child);
  }
  const count = countFor(basis.directory);
  const nodes = Array.from(children).sort(([a], [b]) => a.localeCompare(b));
  return {
    basis: directoryBasis(basis.directory),
    rows: nodes.slice(validated.offset, validated.offset + validated.limit).map(([pathname, values]) => ({
      pathname,
      segment: pathname.slice(pathname.lastIndexOf("/") + 1),
      directCount: count(values.direct),
      descendantCount: count(values.descendants),
      indexableCount: count(values.indexable),
      sitemapCount: count(values.sitemap),
    })),
    selfCount: count(self),
    unassignedCount: count(unassigned),
    totalGroups: count(nodes.length),
    offset: validated.offset,
    limit: validated.limit,
    hasMoreObserved: validated.offset + validated.limit < nodes.length,
  };
}

/** @aiUsage Withdraw old/noindex/paginated pages without applying search inclusion policy. */
export function collectInvalidationPaths({ before, after, knownPaths }: {
  before: readonly PageFacts[]; after: readonly PageFacts[]; knownPaths: readonly PageKey[];
}): readonly PageKey[] {
  const paths = new Map<string, PageKey>();
  for (const key of knownPaths) {
    if (isValidPagePathname(key.pathname)) {
      paths.set(pageKeyKey(key), key);
    }
  }
  for (const page of [...before, ...after]) {
    if (page.route.state !== "unmapped" && isValidPagePathname(page.route.key.pathname)) {
      paths.set(pageKeyKey(page.route.key), page.route.key);
    }
  }
  return Array.from(paths.values());
}

function collectDirectoryPages(input: Parameters<typeof assemblePageDirectory>[0]) {
  const pages: PageFacts[] = [];
  const diagnostics = [...(input.diagnostics ?? [])];
  const owners = new Map<string, PageFacts[]>();
  const groups = new Map<string, PageFacts[]>();
  const seen = new Map<string, string>();
  const enabledSources = new Set(input.sources.filter((source) => source.state === "complete").map((source) => source.sourceId));
  const enabledLocales = new Set(ENABLED_LOCALES);
  const encoder = new TextEncoder();
  let bytes = 0;

  for (const candidate of input.pages) {
    if (input.deadlineAt !== undefined && input.now() >= input.deadlineAt) {
      addDiagnostic({ diagnostics, diagnostic: { code: "directory.deadline_exceeded" } });
      break;
    }
    const page = readDirectoryCandidate({ candidate, audience: input.audience, seen, diagnostics });
    if (!page) {
      continue;
    }
    const uniqueKey = candidateRefKey(page.candidate);
    if (pages.length >= SEO_DIRECTORY_MAX_CANDIDATES) {
      addDiagnostic({ diagnostics, diagnostic: { code: "directory.candidate_limit_exceeded" } });
      break;
    }
    const serialized = JSON.stringify(page);
    bytes += encoder.encode(serialized).byteLength;
    if (bytes > SEO_DIRECTORY_MAX_LIGHTWEIGHT_BYTES) {
      addDiagnostic({ diagnostics, diagnostic: { code: "directory.byte_budget_exceeded" } });
      break;
    }
    seen.set(uniqueKey, serialized);
    pages.push(page);
    if (isPublicRouteOwner({ page, sourceEnabled: enabledSources.has(page.candidate.source.sourceId), enabledLocales }) && page.route.state === "served") {
      appendPage({ map: owners, key: pageKeyKey(page.route.key), page });
      appendPage({ map: groups, key: JSON.stringify([page.translationGroupId, page.route.key.locale]), page });
    }
  }

  return { pages, diagnostics, owners, groups, encoder, bytes };
}

function readDirectoryCandidate({ candidate, audience, seen, diagnostics }: {
  candidate: PageFacts; audience: "public" | "admin"; seen: Map<string, string>; diagnostics: DirectoryDiagnostic[];
}): PageFacts | undefined {
  const parsed = pageFactsSchema.safeParse(candidate);
  if (!parsed.success) {
    addDiagnostic({ diagnostics, diagnostic: { code: "directory.invalid_facts" } });
    return undefined;
  }
  const page = parsed.data;
  if (audience === "public" && (page.access !== "public" || page.publication.state !== "published")) {
    return undefined;
  }
  const candidateKey = candidateRefKey(page.candidate);
  // Request-only fallback variants do not create a second inventory identity.
  const uniqueKey = candidateKey;
  if (seen.has(uniqueKey)) {
    if (seen.get(uniqueKey) !== JSON.stringify(page)) {
      addDiagnostic({ diagnostics, diagnostic: { code: "directory.invalid_facts", sourceId: page.candidate.source.sourceId } });
    }
    return undefined;
  }
  return page;
}

function filteredRows({ basis, query }: { basis: AdminDirectoryBasis; query: InventoryQuery }): AdminInventoryRow[] {
  const search = query.search?.toLocaleLowerCase();
  return basis.rows.filter(({ page, seo }) => {
    const key = page.route.state === "unmapped" ? undefined : page.route.key;
    return matchesPageIdentity({ page, key, query, search })
      && matchesSeoFilters({ seo, query })
      && matchesPathPrefix({ key, prefix: query.pathPrefix });
  }).sort((a, b) => {
    const aPath = a.page.route.state === "unmapped" ? "\uffff" : a.page.route.key.pathname;
    const bPath = b.page.route.state === "unmapped" ? "\uffff" : b.page.route.key.pathname;
    return aPath.localeCompare(bPath) || candidateRefKey(a.page.candidate).localeCompare(candidateRefKey(b.page.candidate));
  });
}

function matchesPageIdentity({ page, key, query, search }: {
  page: PageFacts; key?: PageKey; query: InventoryQuery; search?: string;
}): boolean {
  return (!search || `${page.title} ${key?.pathname ?? ""} ${page.candidate.source.recordId}`.toLocaleLowerCase().includes(search))
    && (query.sourceId === undefined || page.candidate.source.sourceId === query.sourceId)
    && (query.collection === undefined || page.collection === query.collection)
    && (query.locale === undefined || (key?.locale ?? page.candidate.contentLocale) === query.locale)
    && (query.publication === undefined || page.publication.state === query.publication);
}

function matchesSeoFilters({ seo, query }: { seo: AdminInventoryRow["seo"]; query: InventoryQuery }): boolean {
  return (query.indexable === undefined || seo.indexable === query.indexable)
    && (query.includeInSitemap === undefined || seo.includeInSitemap === query.includeInSitemap)
    && (query.reasonCode === undefined || [...seo.indexReasons, ...seo.sitemapReasons].some((reason) => reason.code === query.reasonCode))
    && (query.diagnosticCode === undefined || seo.issues.some((issue) => issue.code === query.diagnosticCode));
}

function matchesPathPrefix({ key, prefix }: { key?: PageKey; prefix?: string }): boolean {
  return prefix === undefined || (key !== undefined && (prefix === "/" || key.pathname === prefix || key.pathname.startsWith(`${prefix}/`)));
}

function directoryBasis(directory: DirectorySnapshot): DirectoryBasis {
  return {
    collectedAt: directory.collectedAt, configurationRevision: directory.configurationRevision,
    contentRelease: directory.contentRelease, completeness: directory.completeness,
    sources: directory.sources, diagnostics: directory.diagnostics,
  };
}

function countFor(directory: DirectorySnapshot): (value: number) => InventoryCount {
  return (value) => directory.completeness === "incomplete"
    ? { state: "unknown", observed: value, reason: "incomplete" }
    : { state: "known", value };
}

function appendPage({ map, key, page }: { map: Map<string, PageFacts[]>; key: string; page: PageFacts }): void {
  const values = map.get(key) ?? [];
  values.push(page);
  map.set(key, values);
}

function addConflict({ conflicts, pages, code }: { conflicts: PageConflict[]; pages: readonly PageFacts[]; code: PageConflict["code"] }): void {
  const candidates: readonly CandidateRef[] = pages.map((page) => page.candidate);
  const page = pages.find((value) => value.route.state !== "unmapped");
  if (page && page.route.state !== "unmapped") {
    conflicts.push({ key: page.route.key, candidates, code });
  }
}

function addDiagnostic({ diagnostics, diagnostic }: { diagnostics: DirectoryDiagnostic[]; diagnostic: DirectoryDiagnostic }): void {
  if (!diagnostics.some((value) => value.code === diagnostic.code && value.sourceId === diagnostic.sourceId)) {
    diagnostics.push(diagnostic);
  }
}
