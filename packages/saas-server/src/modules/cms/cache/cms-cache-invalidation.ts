/** @aiPurpose Order CMS cache invalidation and post-commit effects across tags, pages, Workers cache and delayed repeats. */
import type { CmsEntryRef, CmsEntryStatusRef } from "@xsaas/saas-server/modules/cms/model/index.ts";
import "server-only";

import {
  cmsNavigationKeys,
  collectionSlugs,
  type CmsNavigationKey,
  type CollectionsUnion,
} from "@xsaas/app/config/cms-collections.ts";
import { CMS_CACHE_PURGE_OK, WORKERS_CACHE_PURGE_OUTCOME, type CmsCachePurgeOutcome } from "@xsaas/saas-server/runtime/policy/cache/cache-purge.ts";

import { DATA_CACHE_MEMORY_TTL_MS } from "@xsaas/saas-server/runtime/policy/cache/data-cache.ts";
import {
  EDGE_HTML_ZONE_PURGE_OUTCOME,
  type EdgeHtmlZonePurgeOutcome,
} from "@xsaas/saas-server/runtime/policy/cache/edge-html-cache.ts";

import { CACHE_TAGS } from "@xsaas/saas-server/runtime/policy/cache/cache-tags.ts";

import { BLOG_COLLECTION_SLUG } from "@xsaas/saas-server/modules/content/blog-routing.ts";
import {
  CMS_ENTRY_CHANGES,
  CMS_INVALIDATION_SCOPES,
  isEmptyHeaderItemChange,
  mayHeaderLinkFlip,
  selectEntryWriteItemChange,
  SITE_HEADER_CACHE_TAGS,
  SITE_HEADER_NAVIGATION_KEY,
  type CmsInvalidationScope,
  type HeaderItemChange,
  type PublishStateChange,
} from "@xsaas/saas-server/modules/cms/cache/cms-invalidation-scopes.ts";
import {
  getCmsCollectionNavigationKey,
  getCmsNavigationConfig,
} from "@xsaas/saas-server/modules/cms/navigation/cms-navigation-config.ts";
import { hasCmsCachePurgeFailed, reportCmsCachePurge, reportCmsEffect, runCmsPostCommitEffect, selectCmsCachePurgeOutcome } from "@xsaas/saas-server/modules/cms/cache/cms-cache-purge-report.ts";
import { getCmsSearchCacheTags, isCollectionSearchEnabled } from "../search/selectors";

import { mapInBatches } from "@xsaas/saas-server/runtime/utils/async/map-in-batches.ts";
import { withSpan } from "@xsaas/saas-cloudflare/runtime/trace.ts";

// Each tag is one KV write, and a full CMS clear names every entry.
const CACHE_TAG_INVALIDATION_BATCH_SIZE = 25;

// How long a KV write can take to reach every data center.
const KV_PROPAGATION_SECONDS = 60;
// An isolate can read an old tag answer just before propagation ends, then keep it in memory for
// `DATA_CACHE_MEMORY_TTL_MS`. Until both windows pass, a render (the warm too) can store old data.
const CMS_REPURGE_DELAY_SECONDS = KV_PROPAGATION_SECONDS + DATA_CACHE_MEMORY_TTL_MS / 1000;

const INVALIDATE_SPAN_NAME = "app.cms.invalidate";
const COLLECTION_ATTRIBUTE = "app.cms.collection";
const SLUG_COUNT_ATTRIBUTE = "app.cms.slug_count";
const WARM_ATTRIBUTE = "app.cms.warm";
const PASS_ATTRIBUTE = "app.cms.pass";
const REPURGE_OUTCOME_ATTRIBUTE = "app.cms.repurge.outcome";
const SCOPES_ATTRIBUTE = "app.cms.scopes";
const NAVIGATION_ATTRIBUTE = "app.cms.navigation";
const EDGE_HTML_ZONE_PURGE_ATTRIBUTE = "app.cms.edge_html.zone_purge";
// The collection attribute value when one call spans more than one collection, or none.
const MIXED_COLLECTIONS = "mixed";
const NO_COLLECTION = "none";
// The scopes and navigation attribute value when the call names none.
const NO_SCOPE = "none";

// The first pass runs with the write; the delayed pass is the queued repeat of its purge.
const INVALIDATION_PASS = {
  DELAYED: "delayed",
  INITIAL: "initial",
} as const;

// Set on the first pass only: whether its delayed repeat reached the queue.
const REPURGE_OUTCOME = {
  FAILED: "failed",
  SCHEDULED: "scheduled",
} as const;

import type { CmsInvalidationTarget, CmsCacheDependencies, CmsCacheService } from "../contracts";
/** @aiPurpose Assemble CMS cache invalidation. @aiUsage Inject cache and page capabilities; callers preserve retryable failures and post-commit reporting. */
export function createCmsCacheService({ enabled, store, pages: { purgeCmsPages }, revalidateCacheTag, purgeWorkersCacheAfterWrite, readLiveBlogPostCount, readLiveDocsPageCount, clearNavigationMemos, warmCmsEntryPages, enqueueCmsRepurge }: CmsCacheDependencies): CmsCacheService {
  // Returns the failures, so one failed tag does not stop the later batches.
  async function invalidateCacheTags(tags: string[]): Promise<unknown[]> {
    const results = await mapInBatches({
      items: tags,
      batchSize: CACHE_TAG_INVALIDATION_BATCH_SIZE,
      fn: async (tag) => {
        try {
          await revalidateCacheTag(tag);
          return [];
        } catch (error) {
          return [error];
        }
      },
    });

    return results.flat();
  }

  // Every row in every status: a full clear drops each entry tag, and the page purge keeps the published.
  async function getAllCmsEntryRefs(): Promise<CmsEntryStatusRef[]> {
    return store.getAllCmsEntryRefs();
  }

  /**
   * The one order of every CMS cache invalidation: drop the KV tags, run the page step, then purge
   * Workers Caching by the same tags. Each cache refills from the one before it, so order matters.
   * Returns the purge outcome, and reports it to the scope of `withCmsCachePurgeReport`.
   */
  async function runCmsCacheInvalidation({
    tags,
    purgePages,
  }: {
    tags: readonly string[];
    // Deletes stored HTML and `.md` twins, and returns the zone outcome. Both refill from KV, so
    // they go after the tag drop.
    purgePages?: () => Promise<EdgeHtmlZonePurgeOutcome>;
  }): Promise<CmsCachePurgeOutcome> {
    const uniqueTags = Array.from(new Set(tags));

    const tagFailures = await invalidateCacheTags(uniqueTags);
    reportCmsEffect({ effect: "kvTags", status: tagFailures.length > 0 ? "failed" : "ok" });
    // The memos hold reads of those tags, so they go before a page step can trigger a re-render.
    clearNavigationMemos();

    const failures = [...tagFailures];
    let zonePurge: EdgeHtmlZonePurgeOutcome = EDGE_HTML_ZONE_PURGE_OUTCOME.NONE;
    try {
      zonePurge = purgePages ? await purgePages() : EDGE_HTML_ZONE_PURGE_OUTCOME.NONE;
    } catch (error) {
      zonePurge = EDGE_HTML_ZONE_PURGE_OUTCOME.FAILED;
      failures.push(error);
    }
    // Awaited, so a warm after this call misses the edge.
    let workersCachePurge;
    try {
      workersCachePurge = await purgeWorkersCacheAfterWrite({ tags: uniqueTags });
    } catch (error) {
      workersCachePurge = WORKERS_CACHE_PURGE_OUTCOME.FAILED;
      failures.push(error);
    }
    const outcome = selectCmsCachePurgeOutcome({ zonePurge, workersCachePurge });

    reportCmsCachePurge(outcome);
    reportCmsEffect({ effect: "html", status: outcome.zone });
    reportCmsEffect({ effect: "workersCache", status: outcome.workersCache });

    // Queue consumers retry thrown failures; editor writes capture them after the durable write.
    if (failures.length > 0) {
      throw failures.length === 1
        ? failures[0]
        : new AggregateError(failures, `${failures.length} CMS cache invalidation steps failed`);
    }

    return outcome;
  }

  // What a navigation or search change of a collection drops.
  function getCollectionNavigationAndSearchCacheTags(collectionSlug: CollectionsUnion): string[] {
    const navigationKey = getCmsCollectionNavigationKey(collectionSlug);

    return [
      ...(navigationKey ? getNavigationCacheTags(navigationKey) : []),
      ...(isCollectionSearchEnabled(collectionSlug) ? getCmsSearchCacheTags(collectionSlug) : []),
    ];
  }

  function getNavigationCacheTags(navigationKey: CmsNavigationKey): string[] {
    return [CACHE_TAGS.cmsNavigation(navigationKey), CACHE_TAGS.cmsRedirect(navigationKey)];
  }

  // Every tag one invalidation drops. An entry drops its own tag and the list, count, navigation, and
  // search of its collection, or only the list for a tag write. A navigation drops its tree,
  // redirects, and search; a full clear drops all of them. The sitemap always goes.
  function getCmsInvalidationCacheTags({
    entries,
    entryChange,
    navigationKeys,
    scopes,
  }: Omit<CmsInvalidationTarget, "knownPagePathnames">): string[] {
    const isFullClear = scopes.includes(CMS_INVALIDATION_SCOPES.ALL_CMS);
    const dropsCollectionData = isFullClear || entryChange === CMS_ENTRY_CHANGES.CONTENT;
    const collections = isFullClear
      ? collectionSlugs
      : Array.from(new Set(entries.map(({ collection }) => collection)));
    const navigations = isFullClear ? cmsNavigationKeys : navigationKeys;
    const dropsTagCatalog = isFullClear
      || entries.length > 0
      || scopes.includes(CMS_INVALIDATION_SCOPES.TAG_CATALOG);

    return [
      ...entries.map(({ collection, slug }) => CACHE_TAGS.cmsEntry({ collectionSlug: collection, slug })),
      ...collections.flatMap((collectionSlug) => [
        CACHE_TAGS.cmsCollection(collectionSlug),
        ...(dropsCollectionData
          ? [
            CACHE_TAGS.cmsCollectionCount(collectionSlug),
            ...getCollectionNavigationAndSearchCacheTags(collectionSlug),
          ]
          : []),
      ]),
      ...navigations.flatMap((navigationKey) => [
        ...getNavigationCacheTags(navigationKey),
        ...getCollectionNavigationAndSearchCacheTags(getCmsNavigationConfig(navigationKey).collectionSlug),
      ]),
      ...(scopes.includes(CMS_INVALIDATION_SCOPES.SITE_HEADER) ? SITE_HEADER_CACHE_TAGS : []),
      ...(dropsTagCatalog ? [CACHE_TAGS.CMS_TAGS] : []),
      CACHE_TAGS.SITEMAP,
    ];
  }

  // The (collection, slug) of every entry that references this tag group. Junction rows anchor on the
  // canonical (DEFAULT_LOCALE) tag row, so we join through it by group slug. Callers that need these refs
  // *after* the tag rows are gone (delete) must collect them before the mutation runs.
  async function getCmsTagGroupEntryRefs({
    tagSlug,
  }: {
    tagSlug: string;
  }): Promise<CmsEntryRef[]> {
    return store.getCmsTagGroupEntryRefs({ tagSlug });
  }

  // A tag write: the tag catalog and its pages, plus every entry that renders the tag. Even a new tag
  // with no entry changes `/blog/tags`.
  async function invalidateCmsTagGroupCaches({
    entryRefs,
    knownPagePathnames = [],
  }: {
    entryRefs: CmsEntryRef[];
    // The tag pages of a slug the write renamed or deleted: D1 no longer names them.
    knownPagePathnames?: string[];
  }): Promise<CmsCachePurgeOutcome> {
    return runCmsInvalidation({
      target: {
        entries: entryRefs,
        entryChange: CMS_ENTRY_CHANGES.TAGS,
        knownPagePathnames,
        navigationKeys: [],
        scopes: [CMS_INVALIDATION_SCOPES.TAG_CATALOG],
      },
      warmEntries: [],
      pass: INVALIDATION_PASS.INITIAL,
    });
  }

  // A navigation save. The header shows the docs link while `SITE_HEADER_NAVIGATION_KEY` has a live
  // page, so a save of that navigation purges every stored page only when it can flip that answer.
  async function invalidateCmsNavigationCaches({
    navigationKey,
    knownPagePathnames = [],
    pageChange,
  }: {
    navigationKey: CmsNavigationKey;
    // The tree paths before the save, so a moved or removed page is named too.
    knownPagePathnames?: string[];
    // From `selectNavigationPageChange`: the page entries that the save added and removed.
    pageChange: HeaderItemChange;
  }): Promise<CmsCachePurgeOutcome> {
    const docsLinkMayFlip = navigationKey === SITE_HEADER_NAVIGATION_KEY
      && await mayWriteFlipHeaderLink({ change: pageChange, readLiveItemsAfter: readLiveDocsPageCount });

    return runCmsInvalidation({
      target: {
        entries: [],
        entryChange: CMS_ENTRY_CHANGES.CONTENT,
        knownPagePathnames,
        navigationKeys: [navigationKey],
        scopes: docsLinkMayFlip ? [CMS_INVALIDATION_SCOPES.SITE_HEADER] : [],
      },
      warmEntries: [],
      pass: INVALIDATION_PASS.INITIAL,
    });
  }

  // The one mutation pipeline for CMS entries: `runCmsCacheInvalidation`, then the warm, then a
  // delayed repeat of the purge. Every writer comes through here or through `invalidateEntryAndCollection`.
  async function invalidateCmsEntries({
    entries,
    warmEntries = [],
    knownPagePathnames = [],
    publishStateChange = null,
    purgeSiteHeader = false,
  }: {
    entries: CmsEntryRef[];
    // Only a publish sets this: a delete or a draft save would warm a 404.
    warmEntries?: CmsEntryRef[];
    // Pages the write moved away from, such as the old author page of a renamed author.
    knownPagePathnames?: string[];
    // Set it only when the write moved an entry into or out of the published state.
    publishStateChange?: PublishStateChange | null;
    purgeSiteHeader?: boolean;
  }): Promise<CmsCachePurgeOutcome> {
    return invalidateWrittenCmsEntries({ entries, warmEntries, knownPagePathnames, publishStateChange, purgeSiteHeader });
  }

  // An entry delete. The delete cascades the navigation item away, so the caller reads the entry's
  // navigation paths first. Both passes name them, because a local Cache API delete needs the name.
  async function invalidateDeletedCmsEntry({
    collectionSlug,
    slug,
    pagePathnames,
    publishStateChange,
  }: {
    collectionSlug: CollectionsUnion;
    slug: string;
    pagePathnames: string[];
    // `UNPUBLISHED` when a deleted row was published, else `null`.
    publishStateChange: PublishStateChange | null;
  }): Promise<CmsCachePurgeOutcome> {
    return invalidateWrittenCmsEntries({
      entries: [{ collection: collectionSlug, slug }],
      warmEntries: [],
      knownPagePathnames: pagePathnames,
      publishStateChange,
    });
  }

  async function invalidateWrittenCmsEntries({
    entries,
    warmEntries,
    knownPagePathnames,
    publishStateChange,
    purgeSiteHeader = false,
  }: {
    entries: CmsEntryRef[];
    warmEntries: CmsEntryRef[];
    knownPagePathnames: string[];
    // From `getPublishStateChange`. Only such a write can flip a header link.
    publishStateChange: PublishStateChange | null;
    purgeSiteHeader?: boolean;
  }): Promise<CmsCachePurgeOutcome> {
    const scopes = purgeSiteHeader ? [CMS_INVALIDATION_SCOPES.SITE_HEADER] : publishStateChange
      ? await getPublishStateChangeScopes({ entries, publishStateChange })
      : [];

    return runCmsInvalidation({
      target: { entries, entryChange: CMS_ENTRY_CHANGES.CONTENT, knownPagePathnames, navigationKeys: [], scopes },
      warmEntries,
      pass: INVALIDATION_PASS.INITIAL,
    });
  }

  // Only a write can flip a header link, so only the first pass asks. The delayed pass gets the
  // answer from the queue payload, because the state may have moved since.
  async function getPublishStateChangeScopes({
    entries,
    publishStateChange,
  }: {
    entries: CmsEntryRef[];
    publishStateChange: PublishStateChange;
  }): Promise<CmsInvalidationScope[]> {
    const docsCollection = getCmsNavigationConfig(SITE_HEADER_NAVIGATION_KEY).collectionSlug;
    const [blogLinkMayFlip, docsLinkMayFlip] = await Promise.all([
      mayWriteFlipHeaderLink({
        change: selectEntryWriteItemChange({ entries, collection: BLOG_COLLECTION_SLUG, publishStateChange }),
        readLiveItemsAfter: readLiveBlogPostCount,
      }),
      mayWriteFlipHeaderLink({
        change: selectEntryWriteItemChange({ entries, collection: docsCollection, publishStateChange }),
        readLiveItemsAfter: readLiveDocsPageCount,
      }),
    ]);

    return blogLinkMayFlip || docsLinkMayFlip ? [CMS_INVALIDATION_SCOPES.SITE_HEADER] : [];
  }

  // Reads the live count only when the write changed an item, and a failed read says yes.
  async function mayWriteFlipHeaderLink({
    change,
    readLiveItemsAfter,
  }: {
    change: HeaderItemChange;
    readLiveItemsAfter: () => Promise<number>;
  }): Promise<boolean> {
    if (isEmptyHeaderItemChange(change)) {
      return false;
    }

    let liveItemsAfter: number | null = null;

    try {
      liveItemsAfter = await readLiveItemsAfter();
    } catch (error) {
      console.error("runCmsInvalidation: the live item count for the site header failed", error);
    }

    return mayHeaderLinkFlip({ change, liveItemsAfter });
  }

  /**
   * The delayed pass from the scheduler queue: the same purge after `CMS_REPURGE_DELAY_SECONDS`, to
   * drop pages that a render or the warm stored from old KV data. It does not warm or enqueue again,
   * so it cannot loop. It returns the outcome, so the queue consumer can retry.
   */
  async function repurgeCmsCaches(
    target: CmsInvalidationTarget,
  ): Promise<CmsCachePurgeOutcome> {
    return runCmsInvalidation({ target, warmEntries: [], pass: INVALIDATION_PASS.DELAYED });
  }

  /** One full CMS clear: every tag, every stored page, and every `.md` twin. */
  async function invalidateAllCmsCaches(): Promise<CmsCachePurgeOutcome> {
    return runCmsInvalidation({
      target: {
        entries: [],
        entryChange: CMS_ENTRY_CHANGES.CONTENT,
        knownPagePathnames: [],
        navigationKeys: [],
        scopes: [CMS_INVALIDATION_SCOPES.ALL_CMS],
      },
      warmEntries: [],
      pass: INVALIDATION_PASS.INITIAL,
    });
  }

  async function runCmsInvalidation({
    target,
    warmEntries,
    pass,
  }: {
    target: CmsInvalidationTarget;
    warmEntries: CmsEntryRef[];
    pass: InvalidationPass;
  }): Promise<CmsCachePurgeOutcome> {
    const { entryChange } = target;
    const entries = uniqueEntryRefs(target.entries);
    const knownPagePathnames = Array.from(new Set(target.knownPagePathnames));
    const navigationKeys = Array.from(new Set(target.navigationKeys)).toSorted();
    const scopes = Array.from(new Set(target.scopes)).toSorted();

    if (
      entries.length === 0
      && knownPagePathnames.length === 0
      && navigationKeys.length === 0
      && scopes.length === 0
    ) {
      return CMS_CACHE_PURGE_OK;
    }

    const collections = Array.from(new Set(entries.map(({ collection }) => collection)));

    return withSpan({
      name: INVALIDATE_SPAN_NAME,
      run: async (span) => {
        span.setAttributes({
          [COLLECTION_ATTRIBUTE]: collections.length === 1
            ? collections[0]
            : collections.length === 0 ? NO_COLLECTION : MIXED_COLLECTIONS,
          [SLUG_COUNT_ATTRIBUTE]: entries.length,
          [WARM_ATTRIBUTE]: warmEntries.length > 0,
          [PASS_ATTRIBUTE]: pass,
          [SCOPES_ATTRIBUTE]: scopes.length > 0 ? scopes.join(",") : NO_SCOPE,
          [NAVIGATION_ATTRIBUTE]: navigationKeys.length > 0 ? navigationKeys.join(",") : NO_SCOPE,
        });

        // Reuse even a failed read: the page step may still purge known paths and fixed scopes.
        let allEntryRefs: Promise<CmsEntryStatusRef[]> | null = null;
        const readAllEntryRefs = () => (allEntryRefs ??= getAllCmsEntryRefs());
        let tagEntries = entries;
        const tagReadFailures: unknown[] = [];
        if (scopes.includes(CMS_INVALIDATION_SCOPES.ALL_CMS)) {
          try {
            tagEntries = uniqueEntryRefs([...entries, ...await readAllEntryRefs()]);
          } catch (error) {
            reportCmsEffect({ effect: "kvTags", status: "failed" });
            tagReadFailures.push(error);
          }
        }

        // One call for the whole target, so the zone API gets one request per kind. The pages go
        // inside it, never after it: the warm reads through the edge and would re-store them.
        let outcome: CmsCachePurgeOutcome;
        try {
          outcome = await runCmsCacheInvalidation({
            tags: getCmsInvalidationCacheTags({ entries: tagEntries, entryChange, navigationKeys, scopes }),
            purgePages: async () => {
              const zonePurge = await purgeCmsPages({
                entries,
                knownPagePathnames,
                navigationKeys,
                readAllEntryRefs,
                scopes,
              });

              span.setAttribute(EDGE_HTML_ZONE_PURGE_ATTRIBUTE, zonePurge);

              return zonePurge;
            },
          });
          if (tagReadFailures.length > 0) {
            throw tagReadFailures[0];
          }
        } catch (error) {
          reportCmsEffect({ effect: "warm", status: "skipped_dependency" });
          if (pass === INVALIDATION_PASS.INITIAL) {
            span.setAttribute(
              REPURGE_OUTCOME_ATTRIBUTE,
              await scheduleCmsRepurge({ entries, entryChange, knownPagePathnames, navigationKeys, scopes }),
            );
          }
          throw error;
        }

        await warmInvalidatedEntries({ warmEntries, outcome });

        if (pass === INVALIDATION_PASS.INITIAL) {
          span.setAttribute(
            REPURGE_OUTCOME_ATTRIBUTE,
            await scheduleCmsRepurge({ entries, entryChange, knownPagePathnames, navigationKeys, scopes }),
          );
        }

        return outcome;
      },
    });
  }

  async function warmInvalidatedEntries({ warmEntries, outcome }: {
    warmEntries: CmsEntryRef[];
    outcome: CmsCachePurgeOutcome;
  }): Promise<void> {
    // Fire and forget, so the write does not wait for the re-render.
    if (enabled && warmEntries.length > 0 && !hasCmsCachePurgeFailed(outcome)) {
      const warmScheduled = await runCmsPostCommitEffect({ effect: "warm", run: async () => {
        warmCmsEntryPages({ entries: uniqueEntryRefs(warmEntries) });
      } });
      if (warmScheduled) {
        reportCmsEffect({ effect: "warm", status: "scheduled" });
      }
    } else if (warmEntries.length > 0) {
      reportCmsEffect({ effect: "warm", status: "skipped_dependency" });
    }
  }

  // The write is committed, so a queue fault only loses the repeat; the TTLs still bound the copy.
  async function scheduleCmsRepurge(target: CmsInvalidationTarget): Promise<RepurgeOutcome> {
    try {
      await enqueueCmsRepurge({ ...target, delaySeconds: CMS_REPURGE_DELAY_SECONDS });
      reportCmsEffect({ effect: "delayedRepurge", status: "scheduled" });
      return REPURGE_OUTCOME.SCHEDULED;
    } catch (error) {
      console.error("runCmsInvalidation: the delayed purge could not be queued", error);
      reportCmsEffect({ effect: "delayedRepurge", status: "failed" });
      return REPURGE_OUTCOME.FAILED;
    }
  }

  // One entry, plus the earlier slugs of a rename: every slug is invalidated, only `slug` is warmed.
  async function invalidateEntryAndCollection({
    collectionSlug,
    slug,
    alsoPurgeSlugs = [],
    warm = false,
    publishStateChange = null,
    purgeSiteHeader = false,
  }: {
    collectionSlug: CollectionsUnion;
    slug: string;
    // A rename leaves the previous slug's page and entry tag behind, so name it here; only `slug`
    // still resolves, so only it is warmed.
    alsoPurgeSlugs?: string[];
    warm?: boolean;
    // Set it only when the write moved the entry into or out of the published state.
    publishStateChange?: PublishStateChange | null;
    // A retry cannot infer whether an earlier attempt cleared a changed header link.
    purgeSiteHeader?: boolean;
  }): Promise<CmsCachePurgeOutcome> {
    const entry = { collection: collectionSlug, slug };

    return invalidateCmsEntries({
      entries: [entry, ...alsoPurgeSlugs.map((entrySlug) => ({ ...entry, slug: entrySlug }))],
      warmEntries: warm ? [entry] : [],
      publishStateChange,
      purgeSiteHeader,
    });
  }

  function uniqueEntryRefs(entries: CmsEntryRef[]): CmsEntryRef[] {
    const seen = new Set<string>();

    return entries.filter(({ collection, slug }) => {
      // A collection slug is one URL segment (`/markdown/<collection>/...`), so it holds no `/`.
      const key = `${collection}/${slug}`;

      if (seen.has(key)) {
        return false;
      }

      seen.add(key);
      return true;
    });
  }

  type InvalidationPass = typeof INVALIDATION_PASS[keyof typeof INVALIDATION_PASS];
  type RepurgeOutcome = typeof REPURGE_OUTCOME[keyof typeof REPURGE_OUTCOME];

  return { getAllCmsEntryRefs, getCmsTagGroupEntryRefs, runCmsCacheInvalidation, invalidateCmsTagGroupCaches, invalidateCmsNavigationCaches, invalidateCmsEntries, invalidateDeletedCmsEntry, repurgeCmsCaches, invalidateAllCmsCaches, invalidateEntryAndCollection };
}
