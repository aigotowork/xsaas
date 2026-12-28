import type { WorkersCachePurgeOutcome } from "@xsaas/saas-server/runtime/policy/cache/cache-purge.ts";
import type { EdgeHtmlZonePurgeOutcome } from "@xsaas/saas-server/runtime/policy/cache/edge-html-cache.ts";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";

/** Cache API storage is local to one data center; null storage behaves as a cold cache. */
export interface EdgeHtmlCacheStore {
  delete(key: string): Promise<boolean>;
  match(key: string): Promise<Response | undefined>;
  put(key: string, response: Response): Promise<void>;
}

export interface EdgeHtmlCacheIdentity {
  siteDomain: string;
  buildId: string;
}

export interface EdgeHtmlCacheRequest {
  headers: Headers;
  method: string;
  url: URL;
}

export interface EdgeHtmlCacheEntry {
  key: string;
  locale: Locale;
  servedPathname: string;
  /** HEAD may read an entry, but only GET may store its body. */
  storable: boolean;
}

export interface EdgeHtmlPurgeTargets {
  /** Locale-free paths, including known pages under any subtree. */
  pathnames: string[];
  subtreePathnames?: string[];
}

export interface EdgeHtmlPurgeResult {
  deletedCount: number;
  zonePurge: EdgeHtmlZonePurgeOutcome;
}

/** Trusted invalidation capability. Run before warming. Failures are reported, never thrown. */
export interface EdgeHtmlPagePurger {
  purgePages(targets: EdgeHtmlPurgeTargets): Promise<EdgeHtmlPurgeResult>;
}

/** A zone adapter may load the HTTP implementation lazily; cache reads never call it. */
export interface EdgeHtmlZonePurge {
  isConfigured(): Promise<boolean>;
  getConfig(): Promise<{ zoneId: string } | null>;
  purgeTags(input: { zoneId: string; tags: string[] }): Promise<void>;
  purgePrefixes(input: { zoneId: string; prefixes: string[] }): Promise<void>;
}

export interface EdgeHtmlCacheDependencies extends EdgeHtmlCacheIdentity {
  cache: EdgeHtmlCacheStore | null;
  /** Epoch milliseconds. The stored render timestamp and hit age use this clock. */
  now(): number;
  zonePurge: EdgeHtmlZonePurge;
}

/** Request-local composition; construction performs no I/O. Visitor headers remain unchanged. */
export interface EdgeHtmlCache extends EdgeHtmlPagePurger {
  resolveEntry(request: EdgeHtmlCacheRequest): EdgeHtmlCacheEntry | null;
  readPage(input: { entry: EdgeHtmlCacheEntry; method: string }): Promise<Response | null>;
  storePage(input: {
    ctx: { waitUntil(promise: Promise<unknown>): void };
    entry: EdgeHtmlCacheEntry;
    response: Response;
  }): Response;
}

export interface WorkersCachePurgeResult {
  success: boolean;
  errors: { code: number; message: string }[];
}

export interface WorkersCachePurgeAdapter {
  /** Null when the runtime does not offer Workers Caching purge. */
  purge: ((options: { tags: string[] } | { purgeEverything: true }) => Promise<WorkersCachePurgeResult>) | null;
}

/** Post-commit tag invalidation: bounded sequential batches, no rejected promise. */
export interface WorkersCachePurger {
  purgeTags(input: { tags: readonly string[] }): Promise<WorkersCachePurgeOutcome>;
}

/** Administrative full purge retains provider errors and may reject. */
export interface WorkersCacheAdministration extends WorkersCachePurger {
  isAvailable(): boolean;
  purgeEverything(): Promise<WorkersCachePurgeResult>;
}
