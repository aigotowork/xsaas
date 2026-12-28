import { afterEach, describe, expect, test, vi } from "vitest";

import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";

const { capability, getDBMock, invalidateCmsTagGroupCachesMock } = vi.hoisted(() => ({
  capability: { enabled: true },
  getDBMock: vi.fn(),
  invalidateCmsTagGroupCachesMock: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@xsaas/app/config/cms.ts", () => ({
  get CMS_ENABLED() {
    return capability.enabled;
  },
}));

const { createCmsTagWriter } = await import("./mutations");
import { createCmsTagRepo } from "@xsaas/saas-server/modules/cms/repository/index.ts";
import { assertCmsEnabled } from "../cms-capability";
import type { CmsTagWriter } from "./contracts";
function tags() { return createCmsTagWriter({ store: createCmsTagRepo({ db: getDBMock }), assertCmsEnabled, cache: { getCmsTagGroupEntryRefs: async () => [], invalidateCmsTagGroupCaches: invalidateCmsTagGroupCachesMock }, translation: { translateTagFields: vi.fn() } }); }
function createCmsTag(...args: Parameters<CmsTagWriter["createCmsTag"]>) { return tags().createCmsTag(...args); }
function updateCmsTag(...args: Parameters<CmsTagWriter["updateCmsTag"]>) { return tags().updateCmsTag(...args); }
function deleteCmsTag(...args: Parameters<CmsTagWriter["deleteCmsTag"]>) { return tags().deleteCmsTag(...args); }
function createCmsTagTranslation(...args: Parameters<CmsTagWriter["createCmsTagTranslation"]>) { return tags().createCmsTagTranslation(...args); }

describe("CMS tag mutation deployment capability", () => {
  afterEach(() => {
    capability.enabled = true;
    vi.clearAllMocks();
  });

  test.each([
    { name: "create", run: () => createCmsTag({ name: "Tag", slug: "tag", createdBy: "admin" }) },
    { name: "update", run: () => updateCmsTag({ id: "tag", name: "Changed" }) },
    { name: "delete", run: () => deleteCmsTag("tag") },
    { name: "translate", run: () => createCmsTagTranslation({
      slug: "tag", sourceLocale: DEFAULT_LOCALE, targetLocale: DEFAULT_LOCALE, createdBy: "admin",
    }) },
  ])("rejects direct $name calls before D1 and purge when disabled", async ({ run }) => {
    capability.enabled = false;

    await expect(run()).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    expect(getDBMock).not.toHaveBeenCalled();
    expect(invalidateCmsTagGroupCachesMock).not.toHaveBeenCalled();
  });

  test("enabled creation inserts the tag and invalidates its caches", async () => {
    const created = { id: "tag", name: "Tag", slug: "tag", createdBy: "admin", locale: DEFAULT_LOCALE };
    const valuesMock = vi.fn(() => ({ returning: vi.fn(async () => [created]) }));
    getDBMock.mockReturnValue({
      query: { cmsTagTable: { findFirst: vi.fn(async () => undefined) } },
      insert: vi.fn(() => ({ values: valuesMock })),
    });

    await expect(createCmsTag({ name: created.name, slug: created.slug, createdBy: created.createdBy }))
      .resolves.toEqual(created);
    expect(valuesMock).toHaveBeenCalledWith(expect.objectContaining({ slug: created.slug, locale: DEFAULT_LOCALE }));
    expect(invalidateCmsTagGroupCachesMock).toHaveBeenCalledTimes(1);
  });
});
