import type { CmsEntryReadRepo } from "@xsaas/saas-server/modules/cms/repository/index.ts";
import { expect, test, vi } from "vitest";
import { collectionSlugs } from "@xsaas/app/config/cms-collections.ts";
import { CMS_ENTRY_STATUS } from "@xsaas/saas-server/modules/cms/model/index.ts";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import { createCmsEntryReader } from "./reader";

vi.mock("server-only", () => ({}));

test("readers keep fresh writes on the primary and public reads on the injected cache boundary", async () => {
  const first = store(1);
  const second = store(2);
  const cached = store(3);
  const a = createCmsEntryReader({ primary: first, cached, findById: first.findById });
  const b = createCmsEntryReader({ primary: second, cached: second, findById: second.findById });
  const input = { collectionSlug: collectionSlugs[0], status: CMS_ENTRY_STATUS.PUBLISHED };
  expect(await a.getFreshCmsCollectionCount(input)).toBe(1);
  expect(await b.getFreshCmsCollectionCount(input)).toBe(2);
  expect(await a.getCmsCollectionCount(input)).toBe(3);
  expect(first.countCollection).toHaveBeenCalledWith({ ...input, locale: DEFAULT_LOCALE, status: CMS_ENTRY_STATUS.PUBLISHED, allLocales: false });
  expect(second.readCollection).not.toHaveBeenCalled();
  await a.getFreshCmsCollection({ ...input, allLocales: true });
  expect(first.readCollection).toHaveBeenCalledWith(expect.objectContaining({ allLocales: true, status: CMS_ENTRY_STATUS.PUBLISHED }));
});

test("empty locale coverage does not call storage, and validation precedes I/O", async () => {
  const primary = store(0);
  const reader = createCmsEntryReader({ primary, cached: primary, findById: primary.findById });
  expect(await reader.getEntryLocalesForSlugs({ collectionSlug: collectionSlugs[0], slugs: [], status: CMS_ENTRY_STATUS.PUBLISHED })).toEqual(new Map());
  expect(primary.listLocaleCoverage).not.toHaveBeenCalled();
  expect(() => reader.getCmsCollection({ collectionSlug: collectionSlugs[0], limit: 0 })).toThrow();
  expect(primary.readCollection).not.toHaveBeenCalled();
});

function store(count: number): CmsEntryReadRepo {
  return {
    readCollection: vi.fn(async () => []), countCollection: vi.fn(async () => count),
    findById: vi.fn(async () => null), findBySlug: vi.fn(async () => null),
    listPublishedLocales: vi.fn(async () => []), listLocaleSnapshots: vi.fn(async () => []), listLocaleCoverage: vi.fn(async () => []),
  };
}
