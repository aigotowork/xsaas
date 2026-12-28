import { fixtureRouterClient } from "@xsaas/app/tests/fixtures/contract-action-implementation.ts";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";

// The edge HTML cache key carries the build id, which only the Vite build injects.
vi.stubGlobal("__MARKDOWN_BUILD_ID__", "test-build-id");

// The Cache API purge, exercised through the real key builder: the point of the test is that the
// admin action hands `purgeEdgeHtmlPages` locale-free pathnames, so no key is prefixed twice.

const {
  collectPublicPagesMock,
  getCachePurgeConfigMock,
  purgeWorkersCacheAfterWriteMock,
  purgeZoneCacheEverythingMock,
  purgeZoneCachePrefixesMock,
  revalidateCacheTagMock,
  requireAdminMock,
  revalidatePathMock,
  readOperationLocaleMock,
  workerEnv,
  workersCache,
} = vi.hoisted(() => ({
  collectPublicPagesMock: vi.fn(),
  getCachePurgeConfigMock: vi.fn(),
  purgeWorkersCacheAfterWriteMock: vi.fn(async (__input: { tags: string[] }): Promise<string | undefined> => "ok"),
  purgeZoneCacheEverythingMock: vi.fn(),
  purgeZoneCachePrefixesMock: vi.fn(async (__input: { prefixes: string[] }) => undefined),
  revalidateCacheTagMock: vi.fn(async () => undefined),
  requireAdminMock: vi.fn(async () => ({ userId: "admin" })),
  revalidatePathMock: vi.fn(),
  readOperationLocaleMock: vi.fn<() => Promise<Locale>>(async () => "zh"),
  workerEnv: {} as Record<string, unknown>,
  // Mutable, because local workerd answers `undefined` for `purge`.
  workersCache: {} as { purge?: (options: CachePurgeOptions) => Promise<CachePurgeResult> },
}));

const capability = vi.hoisted(() => ({ enabled: true }));
vi.mock("@xsaas/app/config/cms.ts", () => ({
  get CMS_ENABLED() {
    return capability.enabled;
  },
}));

vi.mock("server-only", () => ({}));

vi.mock("next/cache", () => ({ revalidatePath: revalidatePathMock }));
vi.mock("@xsaas/saas-server/composition/identity/current-session.ts", () => ({ requireAdmin: requireAdminMock }));
vi.mock("@xsaas/saas-vinext/actions/safe-action.ts", () => {
  const actionClient = {
    metadata() {
      return actionClient;
    },
    inputSchema() {
      return actionClient;
    },
    action: (handler: (args: { parsedInput: unknown }) => unknown) =>
      (input?: unknown) => handler({ parsedInput: input }),
  };
  return { actionClient };
});

vi.mock("cloudflare:workers", () => ({
  cache: workersCache,
  env: workerEnv,
}));

vi.mock("@xsaas/saas-cloudflare/runtime/cache.ts", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@xsaas/saas-cloudflare/runtime/cache.ts")>()),
  revalidateCacheTag: revalidateCacheTagMock,
}));

vi.mock("@xsaas/saas-cloudflare/edge/index.ts", async (importOriginal) => ({
  ...await importOriginal<typeof import("@xsaas/saas-cloudflare/edge/index.ts")>(),
  purgeWorkersCacheAfterWrite: ({ tags }: { tags: string[] }) => purgeWorkersCacheAfterWriteMock({ tags }),
}));

vi.mock("@xsaas/saas-server/composition/cms/cache.ts", async (importOriginal) => {
  const original = await importOriginal<typeof import("@xsaas/saas-server/composition/cms/cache.ts")>();
  let service: ReturnType<typeof original.createApplicationCmsCacheService> | undefined;
  return { ...original, createApplicationCmsCacheService: () => service ??= original.createApplicationCmsCacheService() };
});
vi.mock("@xsaas/saas-server/composition/seo/index.ts", () => ({ createApplicationSeoPageService: vi.fn() }));

vi.mock("@xsaas/saas-cloudflare/database/index.ts", () => ({
  getDB: vi.fn(),
  getReadReplicaDB: vi.fn(),
}));

vi.mock("@xsaas/saas-server/modules/seo/sitemap/index.ts", () => ({
  collectPublicPages: collectPublicPagesMock,
}));

vi.mock("@xsaas/saas-cloudflare/composition/cloudflare.ts", () => ({ createApplicationCloudflareZonePurge: () => ({
  getConfig: getCachePurgeConfigMock,
  isConfigured: async () => (await getCachePurgeConfigMock()) !== null,
  purgeEverything: purgeZoneCacheEverythingMock,
  purgePrefixes: purgeZoneCachePrefixesMock,
  purgeTags: vi.fn(async () => undefined),
}) }));

const { SITE_DOMAIN } = await import("@xsaas/app/config/constants.ts");
const { BLOG_LISTING_ROUTES, STATIC_PUBLIC_ROUTES } = await import("@xsaas/app/config/constants/public-site/public-routes.ts");
const { DOCS_EDGE_HTML_PATHNAMES } = await import("@xsaas/saas-server/modules/cms/index.ts");
const { ENABLED_LOCALES } = await import("@xsaas/app/config/i18n/config.ts");
const { localizedPathname } = await import("@xsaas/i18n/localized-pathname.ts");
const { getBuildId } = await import("@xsaas/saas-server/runtime/utils/build-id.ts");
const { CACHE_TAGS } = await import("@xsaas/saas-server/runtime/policy/cache/cache-tags.ts");
const {
  EDGE_HTML_CACHE_TTL_MINUTES,
  EDGE_HTML_CACHE_ZONE_PURGED_TTL_MINUTES,
} = await import("@xsaas/saas-server/runtime/policy/cache/cache-control.ts");
const { EDGE_HTML_ZONE_PURGE_OUTCOME } = await import("@xsaas/saas-server/runtime/policy/cache/edge-html-cache.ts");
const { CMS_PURGE_STATUS, WORKERS_CACHE_PURGE_OUTCOME } = await import("@xsaas/saas-server/runtime/policy/cache/cache-purge.ts");
const { getSearchableCollections } = await import("@xsaas/saas-server/modules/cms/index.ts");
const { formatAdminSystemActionFeedback, localizeAdminSystemActionError } = await import("@xsaas/saas-server/modules/administration/system-actions/index.ts");
const { createApplicationAdminSystemActions } = await import("@xsaas/saas-server/composition/admin/system.ts");
const clearCmsCache = () => createApplicationAdminSystemActions().clearCmsCache();
const clearSearchCache = (collection: Parameters<ReturnType<typeof createApplicationAdminSystemActions>["clearSearchCache"]>[0]) => createApplicationAdminSystemActions().clearSearchCache(collection);
const rebuildSearchIndexes = (collection: Parameters<ReturnType<typeof createApplicationAdminSystemActions>["rebuildSearchIndexes"]>[0]) => createApplicationAdminSystemActions().rebuildSearchIndexes(collection);
const getSystemActionAvailability = () => createApplicationAdminSystemActions().getAvailability();
const purgeCloudflareCdnCache = () => createApplicationAdminSystemActions().purgeCloudflareCdnCache();
const purgeEdgeHtmlCache = () => createApplicationAdminSystemActions().purgeEdgeHtmlCache();
const purgeKvPageCaches = () => createApplicationAdminSystemActions().purgeKvPageCaches();
const purgeWorkersCdnCache = () => createApplicationAdminSystemActions().purgeWorkersCdnCache();

vi.mock("@orpc/server", async () => {
  const actual = await vi.importActual<typeof import("@orpc/server")>("@orpc/server");
  const { actionClient } = await import("@xsaas/saas-vinext/actions/safe-action.ts");
  const { mockContractImplementation } = await import("@xsaas/app/tests/fixtures/contract-action-implementation.ts");
  return {
    ...actual,
    implement: (contract: Parameters<typeof mockContractImplementation>[0]["contract"]) => mockContractImplementation({
      contract,
      actionClient: actionClient as unknown as Parameters<typeof mockContractImplementation>[0]["actionClient"],
      createContext: async () => {
        const { requireAdmin } = await import("@xsaas/saas-server/composition/identity/current-session.ts");
        await requireAdmin();
        const { createApplicationAdminSystemActions } = await import("@xsaas/saas-server/composition/admin/system.ts");
        return { operation: { getLocale: readOperationLocaleMock }, systemActions: createApplicationAdminSystemActions() };
      },
    }),
  };
});

const { administrationSystemRouter: fixtureAdministrationSystemRouter } = await import("@xsaas/saas-server/runtime/http/browser/operations/administration/system.ts");
const { runSystem: runSystemAction } = fixtureRouterClient(fixtureAdministrationSystemRouter);
const { getTranslator, translateMessage } = await import("@xsaas/i18n/translator.ts");
const { ActionError } = await import("@xsaas/saas-server/contracts/action-error.ts");
const { createApplicationCmsCacheService } = await import("@xsaas/saas-server/composition/cms/cache.ts");
const cmsInvalidation = createApplicationCmsCacheService();
const { MARKDOWN_PAGE_CACHE_PREFIX, VINEXT_CACHE_PREFIX } = await import("@xsaas/saas-server/runtime/policy/cache/kv-prefixes.ts");
const [englishFeedback, chineseFeedback] = await Promise.all([
  getTranslator({ locale: "en", namespace: "Client.Admin.SystemFeedback" }),
  getTranslator({ locale: "zh", namespace: "Client.Admin.SystemFeedback" }),
]);

const requestedKeys: string[] = [];
const storedKeys = new Set<string>();

function edgeHtmlKeysOf(pathname: string): string[] {
  return ENABLED_LOCALES.map(
    (locale) =>
      `https://${SITE_DOMAIN}/__edge-html/${getBuildId()}${localizedPathname({ pathname, locale })}`,
  );
}

// The pages the action purges whatever the collector returns, so a rejected pathname adds no key.
const ALWAYS_PURGED_PATHNAMES: readonly string[] = [
  ...STATIC_PUBLIC_ROUTES.map(({ pathname }) => pathname),
  ...BLOG_LISTING_ROUTES.map(({ pathname }) => pathname),
  ...DOCS_EDGE_HTML_PATHNAMES,
];

beforeEach(() => {
  readOperationLocaleMock.mockResolvedValue("zh");
  getCachePurgeConfigMock.mockResolvedValue(null);
  purgeZoneCachePrefixesMock.mockResolvedValue(undefined);
  requestedKeys.length = 0;
  storedKeys.clear();
  vi.stubGlobal("caches", {
    default: {
      delete: async (key: string) => {
        requestedKeys.push(key);
        return storedKeys.delete(key);
      },
      match: async () => undefined,
      put: async () => undefined,
    },
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  vi.restoreAllMocks();
  delete workersCache.purge;
  delete workerEnv.KV_STORE;
});

test("it purges every public page in every locale and counts the deletes", async () => {
  const entryKeys = edgeHtmlKeysOf("/blog/launch-day");

  collectPublicPagesMock.mockResolvedValue([
    { pathname: "/" },
    { pathname: "/blog/launch-day" },
  ]);
  entryKeys.forEach((key) => storedKeys.add(key));

  const result = await purgeEdgeHtmlCache();

  expect(result.deletedKeyCount).toBe(entryKeys.length);
  expect(result.message).toContain(String(entryKeys.length));
  expect(requestedKeys).toEqual(expect.arrayContaining(entryKeys));
  expect(requestedKeys).toEqual(expect.arrayContaining(edgeHtmlKeysOf("/")));
});

// A var or secret change makes no CMS write, so the operator needs one purge that names every page.
test("with a zone purge, it clears every stored page by the root prefix in every locale", async () => {
  getCachePurgeConfigMock.mockResolvedValue({ apiToken: "token", zoneId: "zone" });
  collectPublicPagesMock.mockResolvedValue([]);

  await purgeEdgeHtmlCache();

  const rootPrefixes = edgeHtmlKeysOf("/").map((key) => key.replace(/^https:\/\//, ""));

  expect(purgeZoneCachePrefixesMock).toHaveBeenCalledWith(
    expect.objectContaining({ prefixes: expect.arrayContaining(rootPrefixes) }),
  );
});

// The local delete ran, so this is no error. But other data centers still serve old pages, and the
// operator must not read success.
test("a failed zone purge is a partial result that names the expiry window", async () => {
  getCachePurgeConfigMock.mockResolvedValue({ apiToken: "token", zoneId: "zone" });
  collectPublicPagesMock.mockResolvedValue([]);
  purgeZoneCachePrefixesMock.mockRejectedValueOnce(new Error("rate limited"));

  const result = await purgeEdgeHtmlCache();

  expect(result.zonePurge).toBe(EDGE_HTML_ZONE_PURGE_OUTCOME.FAILED);
  expect(result.partial).toBe(true);
  expect(result.message).toContain(`${EDGE_HTML_CACHE_ZONE_PURGED_TTL_MINUTES} minutes`);
});

test("a zone purge that went through is a full result", async () => {
  getCachePurgeConfigMock.mockResolvedValue({ apiToken: "token", zoneId: "zone" });
  collectPublicPagesMock.mockResolvedValue([]);

  const result = await purgeEdgeHtmlCache();

  expect(result.zonePurge).toBe(EDGE_HTML_ZONE_PURGE_OUTCOME.OK);
  expect(result.partial).toBe(false);
});

// Other data centers keep their old copies, so the panel must warn, not report success.
test("without a zone purge, the result is partial and names the short expiry window", async () => {
  getCachePurgeConfigMock.mockResolvedValue(null);
  collectPublicPagesMock.mockResolvedValue([]);

  const result = await purgeEdgeHtmlCache();

  expect(result.zonePurge).toBe(EDGE_HTML_ZONE_PURGE_OUTCOME.UNCONFIGURED);
  expect(result.partial).toBe(true);
  expect(result.message).toContain(`${EDGE_HTML_CACHE_TTL_MINUTES} minutes`);
});

// A fork's `previewUrl` decides the pathname, so nothing stops it returning an absolute, a
// protocol-relative, or a relative URL. The key builder would take that string verbatim and delete
// a key no request could ever store.
test("it drops a page whose pathname is not a rooted path", async () => {
  collectPublicPagesMock.mockResolvedValue([
    { pathname: "https://cdn.example.com/blog/launch-day" },
    { pathname: "//cdn.example.com/x" },
    { pathname: "blog/launch-day" },
  ]);

  await purgeEdgeHtmlCache();

  const expectedKeys = ALWAYS_PURGED_PATHNAMES.flatMap((pathname) => edgeHtmlKeysOf(pathname));

  expect(new Set(requestedKeys)).toEqual(new Set(expectedKeys));
  expect(requestedKeys.some((key) => key.includes("cdn.example.com"))).toBe(false);
  expect(requestedKeys.some((key) => key.endsWith("blog/launch-day"))).toBe(false);
});

// The collector reads the data cache, which needs a request scope the REST and MCP callers lack.
test("it still purges the static routes when the page collector throws", async () => {
  collectPublicPagesMock.mockRejectedValue(new Error("no request scope"));

  const result = await purgeEdgeHtmlCache();

  expect(result.deletedKeyCount).toBe(0);
  expect(requestedKeys).toEqual(expect.arrayContaining(edgeHtmlKeysOf("/")));
  expect(requestedKeys).toEqual(expect.arrayContaining(edgeHtmlKeysOf("/blog")));
  // No key is localized twice: each one is a key the gate could also have built from a request.
  expect(new Set(requestedKeys).size).toBe(requestedKeys.length);
});

// The zone purge is the only action the Worker cannot always perform, so the panel needs the fact
// before it renders. A refusal must name the credential rather than read as an internal failure.
test("the zone purge is unavailable, and refused, without the Cloudflare config", async () => {
  getCachePurgeConfigMock.mockResolvedValue(null);

  expect(await getSystemActionAvailability()).toEqual({ purgeCloudflareCdnCache: false });
  await expect(purgeCloudflareCdnCache()).rejects.toMatchObject({
    code: "PRECONDITION_FAILED",
    message: expect.stringContaining("CLOUDFLARE_API_TOKEN"),
  });
  expect(purgeZoneCacheEverythingMock).not.toHaveBeenCalled();
});

test("the zone purge reports the purge Cloudflare accepted", async () => {
  const config = { apiToken: "token-1", zoneId: "zone-1" };
  getCachePurgeConfigMock.mockResolvedValue(config);
  purgeZoneCacheEverythingMock.mockResolvedValue({ purgeId: "zone-1" });

  expect(await getSystemActionAvailability()).toEqual({ purgeCloudflareCdnCache: true });

  const result = await purgeCloudflareCdnCache();

  expect(purgeZoneCacheEverythingMock).toHaveBeenCalledWith(config);
  expect(result.message).toContain("zone-1");
});

test("a refusal from Cloudflare surfaces the reason it gave", async () => {
  getCachePurgeConfigMock.mockResolvedValue({ apiToken: "token-1", zoneId: "zone-1" });
  purgeZoneCacheEverythingMock.mockRejectedValue(new Error("10000: Authentication error"));

  await expect(purgeCloudflareCdnCache()).rejects.toMatchObject({
    code: "INTERNAL_SERVER_ERROR",
    message: expect.stringContaining("10000: Authentication error"),
  });
});

// Local workerd answers `undefined` for `purge`.
test("the Workers CDN purge refuses with a stable code when the runtime has no purge", async () => {
  await expect(purgeWorkersCdnCache()).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
});

test("the Workers CDN purge purges everything and reports it", async () => {
  const purge = vi.fn(async () => ({ success: true, errors: [] }));
  workersCache.purge = purge;

  const result = await purgeWorkersCdnCache();

  expect(purge).toHaveBeenCalledWith({ purgeEverything: true });
  expect(result.message).toBeTruthy();
});

test("a Workers CDN purge refusal surfaces the reason it gave", async () => {
  workersCache.purge = vi.fn(async () => ({
    success: false,
    errors: [{ code: 1, message: "purge rate limited" }],
  }));

  await expect(purgeWorkersCdnCache()).rejects.toMatchObject({
    code: "INTERNAL_SERVER_ERROR",
    message: expect.stringContaining("purge rate limited"),
  });
});

test("a search cache clear purges Workers Caching by the search tags, after the KV drop", async () => {
  const searchTags = getSearchableCollections().map((collection) =>
    CACHE_TAGS.cmsSearchCollection(collection));
  purgeWorkersCacheAfterWriteMock.mockImplementationOnce(async () => {
    for (const tag of searchTags) {
      expect(revalidateCacheTagMock).toHaveBeenCalledWith(tag);
    }
  });

  await clearSearchCache(undefined);

  expect(purgeWorkersCacheAfterWriteMock).toHaveBeenCalledWith({ tags: searchTags });
});

// The KV tags dropped, so the action stands, but the panel must warn that edge copies stay.
test("a search cache clear whose Workers Caching purge failed is a partial result that says so", async () => {
  purgeWorkersCacheAfterWriteMock.mockResolvedValueOnce(WORKERS_CACHE_PURGE_OUTCOME.FAILED);

  const failed = await clearSearchCache(undefined);
  const clean = await clearSearchCache(undefined);

  expect(failed.partial).toBe(true);
  expect(clean.partial).toBeUndefined();
  expect(failed.message).not.toBe(clean.message);
});


test.each([
  { failed: true, suffix: "edgeZoneFailed" as const, minutes: EDGE_HTML_CACHE_ZONE_PURGED_TTL_MINUTES },
  { failed: false, suffix: "edgeZoneUnconfigured" as const, minutes: EDGE_HTML_CACHE_TTL_MINUTES },
])("the Chinese action preserves deleted counts, partial status and TTL ($suffix)", async ({ failed, suffix, minutes }) => {
  const entryKeys = edgeHtmlKeysOf("/blog/feedback-regression");
  collectPublicPagesMock.mockResolvedValue([{ pathname: "/blog/feedback-regression" }]);
  getCachePurgeConfigMock.mockResolvedValue(failed ? { apiToken: "token", zoneId: "zone" } : null);
  if (failed) {
    purgeZoneCachePrefixesMock.mockRejectedValue(new Error("rate limited"));
  }
  entryKeys.forEach((key) => storedKeys.add(key));
  const machine = await purgeEdgeHtmlCache();
  const originalMessage = machine.message;
  expect(machine.deletedKeyCount).toBe(entryKeys.length);
  expect(formatAdminSystemActionFeedback({ result: machine, t: englishFeedback })).toBe(originalMessage);

  entryKeys.forEach((key) => storedKeys.add(key));
  const message = chineseFeedback(suffix, {
    message: chineseFeedback("edgePurged", { count: entryKeys.length }),
    minutes,
  });
  await expect(runSystemAction({ type: "purge-edge-html-cache" })).resolves.toEqual({
    success: false,
    partial: true,
    message,
  });
  expect(message).toContain(String(entryKeys.length));
  expect(message).toContain(String(minutes));
  expect(message).not.toBe(originalMessage);
  expect(machine.message).toBe(originalMessage);
  expect(readOperationLocaleMock).toHaveBeenCalledExactlyOnceWith();
  expect(revalidatePathMock).not.toHaveBeenCalled();
});

test("KV purge feedback keeps the machine count and translates the Chinese result", async () => {
  const keys = new Set([`${VINEXT_CACHE_PREFIX}feedback`, `${MARKDOWN_PAGE_CACHE_PREFIX}feedback`]);
  workerEnv.KV_STORE = {
    list: async ({ prefix }: { prefix: string }) => ({
      keys: [...keys].filter((name) => name.startsWith(prefix)).map((name) => ({ name })),
      list_complete: true,
    }),
    delete: async (name: string) => {
      keys.delete(name);
    },
  };
  const result = await purgeKvPageCaches();
  expect(result.deletedKeyCount).toBe(2);
  expect(keys.size).toBe(0);
  expect(formatAdminSystemActionFeedback({ result, t: englishFeedback })).toBe(result.message);
  expect(formatAdminSystemActionFeedback({ result, t: chineseFeedback })).toBe(chineseFeedback("kvPurged", { count: 2 }));
});

test("CMS feedback retains both purge warnings, expiry and retry in Chinese", async () => {
  vi.spyOn(cmsInvalidation, "invalidateAllCmsCaches").mockResolvedValue({
    zone: CMS_PURGE_STATUS.FAILED,
    workersCache: CMS_PURGE_STATUS.FAILED,
  });
  const result = await clearCmsCache();
  expect(result.partial).toBe(true);
  expect(formatAdminSystemActionFeedback({ result, t: englishFeedback })).toBe(result.message);
  const message = formatAdminSystemActionFeedback({ result, t: chineseFeedback });
  expect(message).toContain(chineseFeedback("cmsZoneFailed", { minutes: EDGE_HTML_CACHE_ZONE_PURGED_TTL_MINUTES }));
  expect(message).toContain(chineseFeedback("cmsWorkersFailed"));
  expect(message).toContain(chineseFeedback("retry"));
  await expect(runSystemAction({ type: "clear-cms-cache" })).resolves.toEqual({
    success: false,
    partial: true,
    message,
  });
  expect(revalidatePathMock).not.toHaveBeenCalled();
});

test.each(["en", "zh"] as const)("native system feedback uses the operation's %s locale", async (locale) => {
  const purgeId = "operation-locale-purge";
  readOperationLocaleMock.mockResolvedValue(locale);
  getCachePurgeConfigMock.mockResolvedValue({ apiToken: "token", zoneId: "zone" });
  purgeZoneCacheEverythingMock.mockResolvedValue({ purgeId });
  const t = locale === "en" ? englishFeedback : chineseFeedback;

  await expect(runSystemAction({ type: "purge-cloudflare-cdn-cache" })).resolves.toEqual({
    success: true,
    partial: false,
    message: t("cloudflarePurgedWithId", { purgeId }),
  });
  expect(readOperationLocaleMock).toHaveBeenCalledExactlyOnceWith();
  expect(revalidatePathMock).not.toHaveBeenCalled();
});

test("localized Cloudflare feedback retains the purge identifier", async () => {
  const purgeId = "feedback-purge-42";
  getCachePurgeConfigMock.mockResolvedValue({ apiToken: "token", zoneId: "zone" });
  purgeZoneCacheEverythingMock.mockResolvedValue({ purgeId });
  const result = await purgeCloudflareCdnCache();
  expect(result.message).toBe(englishFeedback("cloudflarePurgedWithId", { purgeId }));
  expect(formatAdminSystemActionFeedback({ result, t: chineseFeedback })).toBe(chineseFeedback("cloudflarePurgedWithId", { purgeId }));
});

test("an action-local refusal is keyed for Chinese while the shared service keeps its English error", async () => {
  await expect(purgeWorkersCdnCache()).rejects.toMatchObject({
    code: "PRECONDITION_FAILED",
    message: englishFeedback("Errors.workersUnavailable"),
  });
  await expect(runSystemAction({ type: "purge-workers-cdn-cache" })).rejects.toMatchObject({
    code: "PRECONDITION_FAILED",
    messageKey: "Client.Admin.SystemFeedback.Errors.workersUnavailable",
  });
  expect(revalidatePathMock).not.toHaveBeenCalled();
});

test("localizing an upstream refusal preserves its details and original machine error", async () => {
  const details = "10000: Authentication error";
  getCachePurgeConfigMock.mockResolvedValue({ apiToken: "token", zoneId: "zone" });
  purgeZoneCacheEverythingMock.mockRejectedValue(new Error(details));
  const machineError = await purgeCloudflareCdnCache().catch((error: unknown) => error);
  expect(machineError).toBeInstanceOf(ActionError);
  const localized = localizeAdminSystemActionError({ error: machineError, t: chineseFeedback });
  expect(localized).toMatchObject({
    code: "INTERNAL_SERVER_ERROR",
    messageKey: "Client.Admin.SystemFeedback.Errors.cloudflareFailed",
    messageParams: { details },
  });
  expect(machineError).toMatchObject({ message: englishFeedback("Errors.cloudflareFailed", { details }) });
  if (!(localized instanceof ActionError) || !localized.messageKey) {
    throw new Error("Expected a keyed action refusal");
  }
  expect(await translateMessage({ locale: "zh", key: localized.messageKey, params: localized.messageParams })).toBe(chineseFeedback("Errors.cloudflareFailed", { details }));
});

test.each([
  { name: "rebuild", run: () => rebuildSearchIndexes(undefined) },
  { name: "search cache", run: () => clearSearchCache(undefined) },
  { name: "CMS cache", run: () => clearCmsCache() },
  { name: "legacy rebuild action", run: () => runSystemAction({ type: "rebuild-search-index" }) },
  { name: "legacy search cache action", run: () => runSystemAction({ type: "clear-search-cache" }) },
  { name: "legacy CMS cache action", run: () => runSystemAction({ type: "clear-cms-cache" }) },
])("disabled CMS rejects $name before invalidation", async ({ run }) => {
  capability.enabled = false;
  try {
    await expect(run()).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    expect(revalidateCacheTagMock).not.toHaveBeenCalled();
    expect(purgeWorkersCacheAfterWriteMock).not.toHaveBeenCalled();
  } finally {
    capability.enabled = true;
  }
});
