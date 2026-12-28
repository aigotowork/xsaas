/** @aiPurpose Pin cancellation of a publication plan without erasing publication history or omitted PATCH fields. */
import { describe, expect, test, vi } from "vitest";
import { CMS_ENTRY_STATUS } from "@xsaas/saas-server/modules/cms/model/index.ts";

vi.mock("server-only", () => ({}));

const { handlePublishedAt } = await import("./helpers");

describe("handlePublishedAt", () => {
  test.each([CMS_ENTRY_STATUS.DRAFT, CMS_ENTRY_STATUS.ARCHIVED])("clears an unfulfilled schedule when explicitly moving to %s", (status) => {
    expect(handlePublishedAt({ now: new Date(),
      status,
      existingEntry: { status: CMS_ENTRY_STATUS.SCHEDULED, publishedAt: new Date(Date.now() + 7 * 86_400_000) },
    })).toBeNull();
  });

  test.each([CMS_ENTRY_STATUS.PUBLISHED, CMS_ENTRY_STATUS.DRAFT, CMS_ENTRY_STATUS.ARCHIVED])("preserves omitted historical dates on a %s entry", (storedStatus) => {
    expect(handlePublishedAt({ now: new Date(),
      status: CMS_ENTRY_STATUS.DRAFT,
      existingEntry: { status: storedStatus, publishedAt: new Date(Date.now() - 86_400_000) },
    })).toBeUndefined();
  });

  test("preserves an omitted schedule date when status and date were not patched", () => {
    expect(handlePublishedAt({ now: new Date(),
      status: CMS_ENTRY_STATUS.SCHEDULED,
      existingEntry: { status: CMS_ENTRY_STATUS.SCHEDULED, publishedAt: new Date(Date.now() + 7 * 86_400_000) },
    })).toBeUndefined();
  });

  test("keeps an explicit future date when scheduling or rescheduling", () => {
    const publishedAt = new Date(Date.now() + 7 * 86_400_000);
    expect(handlePublishedAt({ now: new Date(), status: CMS_ENTRY_STATUS.SCHEDULED, publishedAt })).toBe(publishedAt);
    expect(handlePublishedAt({ now: new Date(), status: CMS_ENTRY_STATUS.SCHEDULED, publishedAt, existingEntry: { status: CMS_ENTRY_STATUS.SCHEDULED, publishedAt } })).toBe(publishedAt);
  });

  test("still refuses a new schedule with a missing or expired date", () => {
    expect(() => handlePublishedAt({ now: new Date(), status: CMS_ENTRY_STATUS.SCHEDULED })).toThrow("publishedAt is required");
    expect(() => handlePublishedAt({ now: new Date(), status: CMS_ENTRY_STATUS.SCHEDULED, publishedAt: new Date(Date.now() - 86_400_000) })).toThrow("publishedAt must be in the future");
  });

  test("still supplies the first publication date and leaves new draft dates omitted", () => {
    expect(handlePublishedAt({ now: new Date(), status: CMS_ENTRY_STATUS.PUBLISHED })).toBeInstanceOf(Date);
    expect(handlePublishedAt({ now: new Date(), status: CMS_ENTRY_STATUS.DRAFT })).toBeUndefined();
  });

  test("supplies the first publication date when an existing unpublished draft omits it", () => {
    expect(handlePublishedAt({ now: new Date(),
      status: CMS_ENTRY_STATUS.PUBLISHED,
      existingEntry: { status: CMS_ENTRY_STATUS.DRAFT, publishedAt: null },
    })).toBeInstanceOf(Date);
  });

  test("refuses a draft becoming scheduled without a publication date", () => {
    expect(() => handlePublishedAt({ now: new Date(),
      status: CMS_ENTRY_STATUS.SCHEDULED,
      existingEntry: { status: CMS_ENTRY_STATUS.DRAFT, publishedAt: null },
    })).toThrow("publishedAt is required");
  });

  test("preserves a previously published date when publishing with the date omitted", () => {
    expect(handlePublishedAt({ now: new Date(),
      status: CMS_ENTRY_STATUS.PUBLISHED,
      existingEntry: { status: CMS_ENTRY_STATUS.PUBLISHED, publishedAt: new Date(Date.now() - 86_400_000) },
    })).toBeUndefined();
  });

  test("does not invent a date on a same-status PATCH of a legacy published row with no date", () => {
    expect(handlePublishedAt({ now: new Date(),
      status: CMS_ENTRY_STATUS.PUBLISHED,
      existingEntry: { status: CMS_ENTRY_STATUS.PUBLISHED, publishedAt: null },
    })).toBeUndefined();
  });
});
