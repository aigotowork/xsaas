import { assert, afterEach, beforeEach, expect, test, vi } from "vitest";
import type { RouteObject, ShouldRevalidateFunctionArgs } from "react-router";
import { collectionSlugs } from "@xsaas/app/config/cms-collections.ts";
import { browserActionClient } from "@xsaas/app/generated/browser/client.ts";
import { adminLoaderArgs, adminRouteContext } from "../../../../testing/route-context.fixture";
import { scenarioEntry } from "../../_components/scenarios/cms.fixture";
import { createCmsCollectionRoute } from "./workspace";

vi.mock("@xsaas/app/generated/browser/client.ts", () => ({ browserActionClient: { getCmsCollectionContext: vi.fn(), getCmsEntryEditor: vi.fn() } }));
const context = adminRouteContext();
const collection = collectionSlugs[0];
const route = createCmsCollectionRoute({ collection, context });
beforeEach(() => vi.resetAllMocks());
afterEach(() => context.queryClient.clear());

function child(path?: string) {
  const selected = route.children?.find((candidate) => path === undefined ? candidate.index : candidate.path === path);
  assert(selected);
  return selected;
}

function load({ route: selected, signal }: { route: RouteObject; signal?: AbortSignal }) {
  assert(typeof selected.loader === "function");
  const pattern = `/admin/cms/${collection}${selected.path ? `/${selected.path}` : ""}`;
  const pathname = pattern.replace(":entryId", scenarioEntry.id);
  const args = adminLoaderArgs({
    request: new Request(`https://fixture.test${pathname}`, { signal }), pattern,
    params: selected.path === ":entryId" ? { entryId: scenarioEntry.id } : {},
  });
  return selected.loader(args);
}

test("list context retains the native HTTP input and cancellation", async () => {
  vi.mocked(browserActionClient.getCmsCollectionContext).mockResolvedValue({ navigationEntrySlugs: ["guide"] });
  expect(await load({ route: child() })).toEqual({ navigationEntrySlugs: ["guide"] });
  expect(browserActionClient.getCmsCollectionContext).toHaveBeenCalledExactlyOnceWith({ collection }, { signal: expect.any(AbortSignal) });
  expect(child("new").loader).toBeUndefined();
  expect(child("new").lazy).toEqual(expect.any(Function));
  expect(child(":entryId").lazy).toEqual(expect.any(Function));
});

test("editor reads preserve native dates and a missing entry becomes a 404", async () => {
  const data = { entry: scenarioEntry, siblings: [], navigationPublicUrl: null };
  vi.mocked(browserActionClient.getCmsEntryEditor).mockResolvedValueOnce(data).mockResolvedValueOnce(null);
  expect(await load({ route: child(":entryId") })).toEqual(data);
  expect(browserActionClient.getCmsEntryEditor).toHaveBeenCalledWith({ collection, id: scenarioEntry.id }, { signal: expect.any(AbortSignal) });
  await expect(load({ route: child(":entryId") })).rejects.toMatchObject({ status: 404 });
});

test.each(["UNAUTHORIZED", "FORBIDDEN"])("native %s refuses without a fallback or second read", async (code) => {
  const refusal = { code };
  vi.mocked(browserActionClient.getCmsCollectionContext).mockRejectedValueOnce(refusal);
  await expect(load({ route: child() })).rejects.toBe(refusal);
  expect(browserActionClient.getCmsCollectionContext).toHaveBeenCalledOnce();
});

test("a query-only transition is shallow while explicit refresh revalidates", () => {
  const shouldRevalidate = child().shouldRevalidate;
  assert(shouldRevalidate);
  const currentUrl = new URL(`https://fixture.test/admin/cms/${collection}?page=2`);
  const args: ShouldRevalidateFunctionArgs = { currentUrl, nextUrl: new URL(`${currentUrl.origin}${currentUrl.pathname}?page=3`), currentParams: {}, nextParams: {}, defaultShouldRevalidate: true };
  expect(shouldRevalidate(args)).toBe(false);
  expect(shouldRevalidate({ ...args, nextUrl: currentUrl })).toBe(true);
  expect(shouldRevalidate({ ...args, nextUrl: new URL(`${currentUrl.origin}${currentUrl.pathname}/saved-entry`) })).toBe(true);
});

test("a cancelled navigation never starts the collection read", async () => {
  const controller = new AbortController();
  controller.abort();
  await expect(load({ route: child(), signal: controller.signal })).rejects.toMatchObject({ name: "AbortError" });
  expect(browserActionClient.getCmsCollectionContext).not.toHaveBeenCalled();
});
