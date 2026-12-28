import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

const {
  enteredSpans,
  fakeSpan,
  spanAttributes,
  workersCache,
} = vi.hoisted(() => {
  const attributes = new Map<string, unknown>();
  // Mutable, because local workerd answers `undefined` for `purge`.
  const cache: { purge?: import("./contracts").WorkersCachePurgeAdapter["purge"] } = {};
  const span = {
    isTraced: true,
    recordException: vi.fn(),
    setAttribute: vi.fn((key: string, value: unknown) => {
      attributes.set(key, value);

      return span;
    }),
    setAttributes: vi.fn(),
  };

  return {
    enteredSpans: [] as string[],
    fakeSpan: span,
    spanAttributes: attributes,
    workersCache: cache,
  };
});

vi.mock("server-only", () => ({}));

vi.mock("cloudflare:workers", () => ({
  tracing: {
    enterSpan: (name: string, callback: (span: unknown) => unknown) => {
      enteredSpans.push(name);

      return callback(fakeSpan);
    },
  },
}));

const { CACHE_TAG_MAX_LENGTH, ZONE_PURGE_TAGS_PER_REQUEST } = await import("@xsaas/app/config/constants.ts");
const { CACHE_TAGS } = await import("@xsaas/saas-server/runtime/policy/cache/cache-tags.ts");
const { WORKERS_CACHE_PURGE_OUTCOME } = await import("@xsaas/saas-server/runtime/policy/cache/cache-purge.ts");
const { createWorkersCachePurger } = await import("./workers-cache-purge");
const { purgeWorkersCacheAfterWrite } = await import("./purge-workers-cache-after-write");

function purgeWorkersCacheTags(input: { tags: readonly string[] }) {
  return createWorkersCachePurger({ purge: workersCache.purge ?? null }).purgeTags(input);
}

const SPAN_NAME = "app.cms.cdn_purge";
const OUTCOME_ATTRIBUTE = "app.cms.outcome";
const TAG_COUNT_ATTRIBUTE = "app.cms.tag_count";

function entryTags(count: number): string[] {
  return Array.from({ length: count }, (_, index) =>
    CACHE_TAGS.cmsEntry({ collectionSlug: "blog", slug: `entry-${index}` }));
}

function purgeAccepting(): ReturnType<typeof vi.fn> {
  const purge = vi.fn(async (__options: { tags: string[] } | { purgeEverything: true }) => ({ success: true, errors: [] }));
  workersCache.purge = purge;

  return purge;
}

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
  delete workersCache.purge;
  enteredSpans.length = 0;
  spanAttributes.clear();
});

describe("purgeWorkersCacheTags", () => {
  test("it dedupes the tags and sends at most one chunk per purge call", async () => {
    const purge = purgeAccepting();
    const tags = entryTags(ZONE_PURGE_TAGS_PER_REQUEST + 1);

    await purgeWorkersCacheTags({ tags: [...tags, tags[0] ?? "", ""] });

    expect(purge).toHaveBeenCalledTimes(2);
    expect(purge).toHaveBeenNthCalledWith(1, { tags: tags.slice(0, ZONE_PURGE_TAGS_PER_REQUEST) });
    expect(purge).toHaveBeenNthCalledWith(2, { tags: tags.slice(ZONE_PURGE_TAGS_PER_REQUEST) });
    expect(enteredSpans).toEqual([SPAN_NAME]);
    expect(spanAttributes.get(TAG_COUNT_ATTRIBUTE)).toBe(tags.length);
    expect(spanAttributes.get(OUTCOME_ATTRIBUTE)).toBe(WORKERS_CACHE_PURGE_OUTCOME.OK);
  });

  test("a refused purge is logged and reported, never thrown", async () => {
    workersCache.purge = vi.fn(async () => ({
      success: false,
      errors: [{ code: 1, message: "rate limited" }],
    }));

    await expect(purgeWorkersCacheTags({ tags: [CACHE_TAGS.SITEMAP] })).resolves.toBe(
      WORKERS_CACHE_PURGE_OUTCOME.FAILED,
    );

    expect(console.error).toHaveBeenCalled();
    expect(spanAttributes.get(OUTCOME_ATTRIBUTE)).toBe(WORKERS_CACHE_PURGE_OUTCOME.FAILED);
    expect(fakeSpan.recordException).not.toHaveBeenCalled();
  });

  test("a purge that throws is logged and reported, never thrown", async () => {
    workersCache.purge = vi.fn(async () => {
      throw new Error("purge exploded");
    });

    await expect(purgeWorkersCacheTags({ tags: [CACHE_TAGS.SITEMAP] })).resolves.toBe(
      WORKERS_CACHE_PURGE_OUTCOME.FAILED,
    );

    expect(spanAttributes.get(OUTCOME_ATTRIBUTE)).toBe(WORKERS_CACHE_PURGE_OUTCOME.FAILED);
    expect(fakeSpan.recordException).toHaveBeenCalledTimes(1);
  });

  // A full CMS clear can span many chunks; one throw must not leave the later ones cached.
  test("a chunk that throws is logged and recorded, and the next chunk is still purged", async () => {
    const purge = purgeAccepting();
    purge.mockRejectedValueOnce(new Error("purge exploded"));
    const tags = entryTags(ZONE_PURGE_TAGS_PER_REQUEST + 1);

    await expect(purgeWorkersCacheTags({ tags })).resolves.toBe(WORKERS_CACHE_PURGE_OUTCOME.FAILED);

    expect(purge).toHaveBeenCalledTimes(2);
    expect(purge).toHaveBeenNthCalledWith(2, { tags: tags.slice(ZONE_PURGE_TAGS_PER_REQUEST) });
    expect(console.error).toHaveBeenCalled();
    expect(fakeSpan.recordException).toHaveBeenCalledTimes(1);
    expect(spanAttributes.get(OUTCOME_ATTRIBUTE)).toBe(WORKERS_CACHE_PURGE_OUTCOME.FAILED);
  });

  // Cloudflare refuses a whole chunk for one bad tag, so the other tags must still go out.
  test("an over-long tag is dropped with a log, and the other tags are purged", async () => {
    const purge = purgeAccepting();

    // The dropped tag stays cached, so the caller hears `failed`.
    await expect(
      purgeWorkersCacheTags({ tags: ["t".repeat(CACHE_TAG_MAX_LENGTH + 1), CACHE_TAGS.SITEMAP] }),
    ).resolves.toBe(WORKERS_CACHE_PURGE_OUTCOME.FAILED);

    expect(purge).toHaveBeenCalledWith({ tags: [CACHE_TAGS.SITEMAP] });
    expect(console.error).toHaveBeenCalled();
    expect(spanAttributes.get(TAG_COUNT_ATTRIBUTE)).toBe(1);
  });

  test("only over-long tags opens no span and purges nothing", async () => {
    const purge = purgeAccepting();

    await expect(
      purgeWorkersCacheTags({ tags: ["t".repeat(CACHE_TAG_MAX_LENGTH + 1)] }),
    ).resolves.toBe(WORKERS_CACHE_PURGE_OUTCOME.FAILED);

    expect(purge).not.toHaveBeenCalled();
    expect(enteredSpans).toEqual([]);
  });

  test("no tags opens no span and purges nothing", async () => {
    const purge = purgeAccepting();

    await expect(purgeWorkersCacheTags({ tags: [] })).resolves.toBe(WORKERS_CACHE_PURGE_OUTCOME.OK);

    expect(purge).not.toHaveBeenCalled();
    expect(enteredSpans).toEqual([]);
  });

  test("no attribute holds tag text", async () => {
    purgeAccepting();

    await purgeWorkersCacheTags({ tags: [CACHE_TAGS.SITEMAP] });

    expect(Array.from(spanAttributes.values())).not.toContain(CACHE_TAGS.SITEMAP);
  });
});

describe("purgeWorkersCacheTags without cache.purge", () => {
  test("it reports unavailable and never throws", async () => {
    await expect(purgeWorkersCacheTags({ tags: [CACHE_TAGS.SITEMAP] })).resolves.toBe(
      WORKERS_CACHE_PURGE_OUTCOME.SKIPPED_UNAVAILABLE,
    );

    expect(enteredSpans).toEqual([SPAN_NAME]);
    expect(spanAttributes.get(OUTCOME_ATTRIBUTE)).toBe(
      WORKERS_CACHE_PURGE_OUTCOME.SKIPPED_UNAVAILABLE,
    );
  });
});

describe("purgeWorkersCacheAfterWrite", () => {
  test("a failed purge never rejects into the write that ran before it", async () => {
    workersCache.purge = vi.fn(async () => {
      throw new Error("purge exploded");
    });

    await expect(
      purgeWorkersCacheAfterWrite({ purger: createWorkersCachePurger({ purge: workersCache.purge ?? null }), tags: [CACHE_TAGS.SITEMAP] }),
    ).resolves.toBe(WORKERS_CACHE_PURGE_OUTCOME.FAILED);
    expect(workersCache.purge).toHaveBeenCalledWith({ tags: [CACHE_TAGS.SITEMAP] });
  });

  test("a lazy adapter failure cannot reject into a committed write", async () => {
    const purger = { purgeTags: vi.fn(async () => {
      throw new Error("adapter could not load");
    }) };
    await expect(purgeWorkersCacheAfterWrite({ purger, tags: [CACHE_TAGS.SITEMAP] }))
      .resolves.toBe(WORKERS_CACHE_PURGE_OUTCOME.FAILED);
  });

  test("separate purgers preserve their own adapter and availability", async () => {
    const firstPurge = vi.fn(async () => ({ success: true, errors: [] }));
    const first = createWorkersCachePurger({ purge: firstPurge });
    const second = createWorkersCachePurger({ purge: null });
    expect(first.isAvailable()).toBe(true);
    expect(second.isAvailable()).toBe(false);
    await expect(first.purgeTags({ tags: [CACHE_TAGS.SITEMAP] })).resolves.toBe(WORKERS_CACHE_PURGE_OUTCOME.OK);
    await expect(second.purgeTags({ tags: [CACHE_TAGS.SITEMAP] })).resolves.toBe(WORKERS_CACHE_PURGE_OUTCOME.SKIPPED_UNAVAILABLE);
    expect(firstPurge).toHaveBeenCalledTimes(1);
    await expect(first.purgeEverything()).resolves.toEqual({ success: true, errors: [] });
    expect(firstPurge).toHaveBeenLastCalledWith({ purgeEverything: true });
    await expect(second.purgeEverything()).rejects.toThrow("not available");
  });
});
