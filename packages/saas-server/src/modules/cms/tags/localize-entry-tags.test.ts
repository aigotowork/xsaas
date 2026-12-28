import { expect, test } from "vitest";
import { DEFAULT_LOCALE, LOCALES } from "@xsaas/app/config/i18n/config.ts";
import { localizeEntryTags } from "./localize-entry-tags";
import type { CmsEntryTagsForDisplay } from "./types";

const tags: CmsEntryTagsForDisplay = [{ tag: {
  id: "canonical-tag", slug: "topic", locale: DEFAULT_LOCALE,
  name: "Canonical label", description: "Canonical description", color: null,
  createdBy: "author", createdAt: new Date(0), updatedAt: new Date(0), updateCounter: 0,
} }];

test.each(LOCALES.filter((locale) => locale !== DEFAULT_LOCALE))("uses the %s translation without changing canonical tag identity", (locale) => {
  const labels = new Map([[JSON.stringify([locale, tags[0].tag.slug]), { name: "Localized label", description: null }]]);
  const localized = localizeEntryTags({ tags, locale, labels });
  expect(localized[0].tag).toEqual({ ...tags[0].tag, name: "Localized label", description: null });
  expect(tags[0].tag.name).toBe("Canonical label");
  expect(localizeEntryTags({ tags, locale, labels: new Map() })[0]).toBe(tags[0]);
  expect(localizeEntryTags({ tags, locale: DEFAULT_LOCALE, labels })).toBe(tags);
});

test("accepts an entry with no canonical tags", () => {
  expect(localizeEntryTags({ tags: undefined, locale: DEFAULT_LOCALE, labels: new Map() })).toEqual([]);
});


test("accepts a minimal readonly tag projection and preserves junction fields", () => {
  const projected = [{ position: 2, tag: { id: "tag", slug: "topic", name: "Name", description: null } }] as const;
  const result = localizeEntryTags({ tags: projected, locale: DEFAULT_LOCALE, labels: new Map() });
  expect(result).toBe(projected);
  expect(result[0].position).toBe(2);
  expect(result[0].tag.id).toBe("tag");
});
