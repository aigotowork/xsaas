import "server-only";

import { AUTH_SESSION_PRESENT_COOKIE_NAME, SESSION_COOKIE_NAME, HTML_CONTENT_TYPE } from "@xsaas/app/config/constants.ts";
import { EDGE_HTML_CACHE_CONTROL, EDGE_HTML_CACHE_ZONE_PURGED_CACHE_CONTROL } from "@xsaas/saas-server/runtime/policy/cache/cache-control.ts";
import { EDGE_HTML_CACHE_AGE_HEADER, EDGE_HTML_ZONE_PURGE_OUTCOME, type EdgeHtmlZonePurgeOutcome } from "@xsaas/saas-server/runtime/policy/cache/edge-html-cache.ts";
import { STATIC_PUBLIC_ROUTES } from "@xsaas/app/config/constants/public-site/public-routes.ts";
import { ENABLED_LOCALES, LOCALE_COOKIE_NAME } from "@xsaas/app/config/i18n/config.ts";
import { decideLocaleRoute } from "@xsaas/i18n/routing/middleware.ts";
import { BLOG_BASE_PATH } from "@xsaas/saas-server/modules/content/blog-routing.ts";
import { DOCS_BASE_PATH } from "@xsaas/saas-server/modules/cms/navigation/index.ts";
import { mayBeStoredHtmlPage } from "./edge-html-cache-prefilter";
import { isOgImagePathname } from "@xsaas/saas-server/modules/seo/og/og-paths.ts";
import { localizedPathname } from "@xsaas/i18n/localized-pathname.ts";
import { mapInBatches } from "@xsaas/saas-server/runtime/utils/async/map-in-batches.ts";
import type { EdgeHtmlCache, EdgeHtmlCacheDependencies, EdgeHtmlCacheIdentity, EdgeHtmlCacheRequest, EdgeHtmlCacheEntry, EdgeHtmlPurgeResult, EdgeHtmlPurgeTargets, EdgeHtmlZonePurge } from "./contracts";

/** Key space of the stored copies. Never a route: no request ever carries this prefix. */
const EDGE_HTML_CACHE_KEY_PREFIX = "/__edge-html";

// Keyed on our own domain, not on the request's: every hostname that reaches this Worker serves the
// same page, and the purge — which runs without a request — then names the very same key.
const EDGE_HTML_CACHE_KEY_SCHEME = "https://";

// The visitor's own policy, parked while the stored copy carries the one the Cache API reads. A hit
// puts it back, so a hit and a miss leave with the same `cache-control`.
const PARKED_CACHE_CONTROL_HEADER = "x-edge-html-cache-original";

// When the stored copy was rendered, in epoch milliseconds. Ours, not the Cache API's `age`, which
// Cloudflare does not document for `cache.match`. A hit turns it into `EDGE_HTML_CACHE_AGE_HEADER`.
const STORED_AT_HEADER = "x-edge-html-cache-stored-at";

// A client-side navigation asks the same URL for a flight payload rather than a document, and
// Vinext varies its answer on these. A stored page must never answer one.
const ROUTER_REQUEST_HEADERS = [
  "rsc",
  "next-url",
  "next-router-prefetch",
  "next-router-state-tree",
];

/** Section roots whose whole subtree is public: the blog and docs entry, listing, and facet pages. */
const PUBLIC_PAGE_BASE_PATHS = [BLOG_BASE_PATH, DOCS_BASE_PATH];

const PUBLIC_PAGE_PATHNAMES: ReadonlySet<string> = new Set(
  STATIC_PUBLIC_ROUTES.map(({ pathname }) => pathname),
);

/** One purge names every served locale of every affected page, so the deletes stay bounded. */
const PURGE_BATCH_SIZE = 10;

// Cloudflare cannot purge a URL that uses a custom cache key, and this key is one, so the stored
// copy carries a tag per page instead. Commas separate tags in the header, so they are stripped.
const EDGE_HTML_CACHE_TAG_PREFIX = "edge-html";

/** Supplies storage, time and zone invalidation without acquiring any platform resources. */
export function createEdgeHtmlCache({ cache, now, zonePurge, ...identity }: EdgeHtmlCacheDependencies): EdgeHtmlCache {
  return {
    resolveEntry: (request) => resolveEdgeHtmlCacheEntry({ ...request, ...identity }),
    readPage: (input) => readEdgeHtmlPage({ ...input, cache, now }),
    storePage: (input) => storeEdgeHtmlPage({ ...input, cache, now, zonePurge, identity }),
    purgePages: (targets) => purgeEdgeHtmlPages({ ...targets, cache, zonePurge, identity }),
  };
}

// The Cache API outlives a deploy; the build identity prevents replaying the previous build's chunks.
function buildEdgeHtmlCacheKey({ servedPathname, identity }: { servedPathname: string; identity: EdgeHtmlCacheIdentity }): string {
  return `${EDGE_HTML_CACHE_KEY_SCHEME}${buildEdgeHtmlCachePurgePrefix({ servedPathname, identity })}`;
}

function buildEdgeHtmlCachePurgePrefix({ servedPathname, identity }: { servedPathname: string; identity: EdgeHtmlCacheIdentity }): string {
  return `${identity.siteDomain}${EDGE_HTML_CACHE_KEY_PREFIX}/${identity.buildId}${servedPathname}`;
}

function buildEdgeHtmlCacheTag({ servedPathname, identity }: { servedPathname: string; identity: EdgeHtmlCacheIdentity }): string {
  return `${EDGE_HTML_CACHE_TAG_PREFIX}:${identity.buildId}:${servedPathname}`.replaceAll(",", "");
}

// Hand-rolled on purpose: the only cookie parsers here are Hono's, and this module answers the
// warm read path, so it must not drag the API framework in for two lookups per request.
function readCookie({ headers, name }: { headers: Headers; name: string }): string | null {
  const cookie = headers.get("cookie");

  if (!cookie) {
    return null;
  }

  for (const part of cookie.split(";")) {
    const separator = part.indexOf("=");

    if (separator !== -1 && part.slice(0, separator).trim() === name) {
      return decodeURIComponent(part.slice(separator + 1).trim());
    }
  }

  return null;
}

function isPublicPagePathname(pathname: string): boolean {
  // A card and its page share a URL and differ only by `Accept`, which this key does not name.
  if (isOgImagePathname(pathname)) {
    return false;
  }

  if (PUBLIC_PAGE_PATHNAMES.has(pathname)) {
    return true;
  }

  return PUBLIC_PAGE_BASE_PATHS.some(
    (basePath) => pathname === basePath || pathname.startsWith(`${basePath}/`),
  );
}

/**
 * The stored copy this request may read and write, or `null` when it must reach the app.
 *
 * Decided from the URL and the request headers alone. Call it after the Markdown branch of
 * `worker-entrypoint.ts`: an `Accept: text/markdown` request has already been answered there.
 */
export function resolveEdgeHtmlCacheEntry({
  headers,
  method,
  url,
  ...identity
}: EdgeHtmlCacheRequest & EdgeHtmlCacheIdentity): EdgeHtmlCacheEntry | null {
  // First, so the entrypoint's prefilter can never be narrower than this gate.
  if (!mayBeStoredHtmlPage({ headers, method, url })) {
    return null;
  }

  if (ROUTER_REQUEST_HEADERS.some((header) => headers.has(header))) {
    return null;
  }

  // The readable hint can be cleared independently of the HttpOnly authentication cookie.
  if ([AUTH_SESSION_PRESENT_COOKIE_NAME, SESSION_COOKIE_NAME, `__Secure-${SESSION_COOKIE_NAME}`]
    .some((name) => readCookie({ headers, name }) !== null)) {
    return null;
  }

  // The decision `src/proxy.ts` acts on, so a stored copy never answers a request it would redirect.
  const decision = decideLocaleRoute({
    pathname: url.pathname,
    search: url.search,
    cookieLocale: readCookie({ headers, name: LOCALE_COOKIE_NAME }),
    acceptLanguage: headers.get("accept-language"),
  });

  if (!decision || decision.type === "redirect" || !isPublicPagePathname(decision.pathname)) {
    return null;
  }

  // One key per page, the one the purge names. The proxy also serves other spellings of the same
  // URL (`//blog`, `/%62log`), and a copy stored under one of them would outlive every purge.
  if (new URL(decision.canonical, url).pathname !== url.pathname) {
    return null;
  }

  return {
    key: buildEdgeHtmlCacheKey({ servedPathname: url.pathname, identity }),
    locale: decision.locale,
    servedPathname: url.pathname,
    storable: method === "GET",
  };
}

// Undoes what `storeEdgeHtmlPage` changed, so a hit is indistinguishable from a miss apart from the
// debug headers: the age set here and the status the entry stamps.
function restoreVisitorHeaders({ stored, now }: { stored: Response; now: number }): Headers {
  const headers = new Headers(stored.headers);
  const parked = headers.get(PARKED_CACHE_CONTROL_HEADER);
  const ageSeconds = selectEdgeHtmlCacheAgeSeconds({
    storedAt: headers.get(STORED_AT_HEADER),
    now,
  });

  headers.delete(PARKED_CACHE_CONTROL_HEADER);
  headers.delete(STORED_AT_HEADER);
  headers.delete("age");
  headers.delete("cache-tag");

  if (parked) {
    headers.set("cache-control", parked);
  } else {
    headers.delete("cache-control");
  }

  if (ageSeconds !== null) {
    headers.set(EDGE_HTML_CACHE_AGE_HEADER, String(ageSeconds));
  }

  return headers;
}

/** Whole seconds since the copy was stored, or `null` when the stored timestamp is unreadable. */
export function selectEdgeHtmlCacheAgeSeconds({
  storedAt,
  now,
}: {
  storedAt: string | null;
  now: number;
}): number | null {
  const storedAtMs = storedAt === null ? Number.NaN : Number(storedAt);

  if (!Number.isFinite(storedAtMs)) {
    return null;
  }

  // The machine that reads the copy may run a clock behind the one that wrote it.
  return Math.max(0, Math.floor((now - storedAtMs) / 1000));
}

/** The stored page for this entry, or `null` on a miss. */
async function readEdgeHtmlPage({
  entry,
  method,
  cache,
  now,
}: Parameters<EdgeHtmlCache["readPage"]>[0] & Pick<EdgeHtmlCacheDependencies, "cache" | "now">): Promise<Response | null> {
  if (!cache) {
    return null;
  }

  const stored = await cache.match(entry.key);

  if (!stored) {
    return null;
  }

  const headers = restoreVisitorHeaders({ stored, now: now() });

  if (method === "HEAD") {
    void stored.body?.cancel();

    return new Response(null, { headers, status: stored.status, statusText: stored.statusText });
  }

  return new Response(stored.body, {
    headers,
    status: stored.status,
    statusText: stored.statusText,
  });
}

function isStorableHtmlPage(response: Response): boolean {
  return (
    response.status === 200 &&
    (response.headers.get("content-type") ?? "").startsWith(HTML_CONTENT_TYPE)
  );
}

/**
 * Writes the fully post-processed page back under its synthetic key and returns the visitor's copy
 * untouched. The body streams (Suspense), so the copy is written through `waitUntil` and the
 * visitor never waits on it.
 */
function storeEdgeHtmlPage({
  ctx,
  entry,
  response,
  cache,
  now,
  zonePurge,
  identity,
}: Parameters<EdgeHtmlCache["storePage"]>[0] & Pick<EdgeHtmlCacheDependencies, "cache" | "now" | "zonePurge"> & {
  identity: EdgeHtmlCacheIdentity;
}): Response {
  if (!cache || !entry.storable || !isStorableHtmlPage(response)) {
    return response;
  }

  const headers = new Headers(response.headers);
  const visitorCacheControl = headers.get("cache-control");

  if (visitorCacheControl) {
    headers.set(PARKED_CACHE_CONTROL_HEADER, visitorCacheControl);
  }

  headers.set("cache-tag", buildEdgeHtmlCacheTag({ servedPathname: entry.servedPathname, identity }));
  // Render time, not put time: the put waits on the zone lookup and on the whole streamed body.
  headers.set(STORED_AT_HEADER, String(now()));
  // A stored copy answers every anonymous visitor, so a cookie one render set must never replay.
  headers.delete("set-cookie");

  const body = response.clone().body;

  // In `waitUntil`, so the zone lookup never delays the visitor.
  ctx.waitUntil((async () => {
    // The Cache API reads this header and ignores the page's own `no-store`, which is what lets the
    // visitor keep an uncacheable response while the copy is still stored.
    headers.set("cache-control", selectEdgeHtmlCacheControl({
      zonePurgeConfigured: await isZonePurgeConfiguredForStore(zonePurge),
    }));
    await cache.put(entry.key, new Response(body, {
      headers,
      status: response.status,
      statusText: response.statusText,
    }));
  })().catch((error: unknown) => {
    console.error("Edge HTML cache write failed", error);
  }));

  return response;
}

/** The long TTL needs a zone purge: without one, a purge reaches only the data center that ran it. */
export function selectEdgeHtmlCacheControl({
  zonePurgeConfigured,
}: {
  zonePurgeConfigured: boolean;
}): string {
  return zonePurgeConfigured ? EDGE_HTML_CACHE_ZONE_PURGED_CACHE_CONTROL : EDGE_HTML_CACHE_CONTROL;
}

// Lazy, so the read path that shares this module never loads the API client. A fault keeps the short TTL.
async function isZonePurgeConfiguredForStore(zonePurge: EdgeHtmlZonePurge): Promise<boolean> {
  try {
    return await zonePurge.isConfigured();
  } catch {
    return false;
  }
}

/**
 * Drops the stored page of every `pathname` and `subtreePathname`, in every served locale. Call it
 * before any warm of the same page, or the warm reads the old copy again. Never throws. The local
 * delete cannot match a prefix, so name each known page under a subtree (docs/runtime/edge-caching.md).
 */
async function purgeEdgeHtmlPages({
  pathnames,
  subtreePathnames = [],
  cache,
  zonePurge: zoneAdapter,
  identity,
}: EdgeHtmlPurgeTargets & Pick<EdgeHtmlCacheDependencies, "cache"> & {
  zonePurge: EdgeHtmlZonePurge;
  identity: EdgeHtmlCacheIdentity;
}): Promise<EdgeHtmlPurgeResult> {
  if (!cache) {
    return { deletedCount: 0, zonePurge: EDGE_HTML_ZONE_PURGE_OUTCOME.NONE };
  }

  const keys = new Set<string>();
  const prefixes = new Set<string>();

  for (const servedPathname of localizeForEveryLocale(subtreePathnames)) {
    keys.add(buildEdgeHtmlCacheKey({ servedPathname, identity }));
    prefixes.add(buildEdgeHtmlCachePurgePrefix({ servedPathname, identity }));
  }

  const prefixList = Array.from(prefixes);
  const tags = new Set<string>();

  for (const servedPathname of localizeForEveryLocale(pathnames)) {
    keys.add(buildEdgeHtmlCacheKey({ servedPathname, identity }));

    // Cloudflare matches a prefix on the raw string, so a page under a subtree needs no tag.
    const purgePrefix = buildEdgeHtmlCachePurgePrefix({ servedPathname, identity });

    if (!prefixList.some((prefix) => purgePrefix.startsWith(prefix))) {
      tags.add(buildEdgeHtmlCacheTag({ servedPathname, identity }));
    }
  }

  let failedDeletes = 0;
  let lastDeleteError: unknown;
  const [deleted, zonePurge] = await Promise.all([
    mapInBatches({
      items: Array.from(keys),
      batchSize: PURGE_BATCH_SIZE,
      // Own `.catch` per key: this runs after the mutation committed, so one failed delete must not
      // fail the action or stop the other keys. One log per purge, so an outage cannot flood logs.
      fn: (key) => cache.delete(key).catch((error: unknown) => {
        failedDeletes += 1;
        lastDeleteError = error;
        return false;
      }),
    }),
    purgeEdgeHtmlPagesAcrossColos({ tags: Array.from(tags), prefixes: prefixList, zonePurge: zoneAdapter }),
  ]);

  if (failedDeletes > 0) {
    console.error("purgeEdgeHtmlPages: edge cache deletes failed", {
      failed: failedDeletes,
      total: keys.size,
      error: lastDeleteError,
    });
  }

  return { deletedCount: deleted.filter(Boolean).length, zonePurge };
}

function localizeForEveryLocale(pathnames: string[]): Set<string> {
  const servedPathnames = new Set<string>();

  for (const pathname of pathnames) {
    for (const locale of ENABLED_LOCALES) {
      servedPathnames.add(localizedPathname({ pathname, locale }));
    }
  }

  return servedPathnames;
}

/**
 * Zone-wide invalidation never rejects a committed publish. The application supplies a lazy zone
 * adapter, so cache reads never load the HTTP client. The TTL bounds any failed purge.
 */
async function purgeEdgeHtmlPagesAcrossColos({
  tags,
  prefixes,
  zonePurge,
}: {
  tags: string[];
  prefixes: string[];
  zonePurge: EdgeHtmlZonePurge;
}): Promise<EdgeHtmlZonePurgeOutcome> {
  if (tags.length === 0 && prefixes.length === 0) {
    return EDGE_HTML_ZONE_PURGE_OUTCOME.NONE;
  }

  try {
    const config = await zonePurge.getConfig();

    if (!config) {
      return EDGE_HTML_ZONE_PURGE_OUTCOME.UNCONFIGURED;
    }

    // Own `.catch` each, so a refused tag purge does not cancel the prefix purge.
    const results = await Promise.all([
      tags.length > 0
        ? zonePurge.purgeTags({ ...config, tags }).then(() => true, (error: unknown) => {
            console.error("purgeEdgeHtmlPagesAcrossColos: zone tag purge failed", error);
            return false;
          })
        : true,
      prefixes.length > 0
        ? zonePurge.purgePrefixes({ ...config, prefixes }).then(() => true, (error: unknown) => {
            console.error("purgeEdgeHtmlPagesAcrossColos: zone prefix purge failed", error);
            return false;
          })
        : true,
    ]);

    return results.every(Boolean)
      ? EDGE_HTML_ZONE_PURGE_OUTCOME.OK
      : EDGE_HTML_ZONE_PURGE_OUTCOME.FAILED;
  } catch (error) {
    // The TTL is the backstop.
    console.error("purgeEdgeHtmlPagesAcrossColos: zone cache purge failed", error);
    return EDGE_HTML_ZONE_PURGE_OUTCOME.FAILED;
  }
}
