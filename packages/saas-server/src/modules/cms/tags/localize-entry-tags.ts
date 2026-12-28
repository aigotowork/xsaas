import { DEFAULT_LOCALE, type Locale } from "@xsaas/app/config/i18n/config.ts";

export function localizeEntryTags<T extends { tag: { slug: string; name: string; description: string | null } }>({ tags, locale, labels }: {
  tags: readonly T[] | undefined; locale: Locale;
  labels: ReadonlyMap<string, { name: string; description: string | null }>;
}): readonly T[] {
  if (locale === DEFAULT_LOCALE) {
    return tags ?? [];
  }
  return (tags ?? []).map((entryTag) => {
    const overlay = labels.get(JSON.stringify([locale, entryTag.tag.slug]));
    return overlay ? { ...entryTag, tag: { ...entryTag.tag, name: overlay.name, description: overlay.description } } : entryTag;
  });
}
