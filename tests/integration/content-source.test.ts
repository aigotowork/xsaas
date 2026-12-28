/// <reference types="@cloudflare/vitest-plugin/types" />
import { eq } from "drizzle-orm";
import { afterEach, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { CMS_ENABLED } from "@xsaas/app/config/cms.ts";
import { SEO_DIRECTORY_DEADLINE_MS } from "@xsaas/app/config/constants/seo.ts";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { cmsEntryTable, cmsEntryTagTable, cmsTagTable, userTable } from "@xsaas/app/db/schema.ts";
import { DEFAULT_LOCALE, ENABLED_LOCALES } from "@xsaas/app/config/i18n/config.ts";
import { getTranslator } from "@xsaas/i18n/translator.ts";
import { createCmsContentSource } from "@xsaas/saas-server/modules/content/index.ts";
import { createApplicationContentCmsGateway } from "@xsaas/saas-server/composition/content/cms.ts";

const collectCmsSource = createCmsContentSource({ gateway: createApplicationContentCmsGateway(), enabled: CMS_ENABLED }).collect;

const MODULE_LOAD_TIMEOUT_MS = 60_000;
const db = getDB();
let authorId: string;
let tagId: string;
const translationLocale = ENABLED_LOCALES.find((locale) => locale !== DEFAULT_LOCALE);
describe.skipIf(!CMS_ENABLED)("source-neutral CMS facts with real D1", () => {
  beforeAll(async () => {
    // Vite transforms lazy dependencies at first use; production loads prebuilt modules.
    // Keep runner compilation outside the unchanged business deadline.
    await Promise.all([
      import("@xsaas/saas-server/modules/cms/entry/helpers.ts"),
      import("@xsaas/saas-server/modules/content/sources/cms-tags.ts"),
      ...ENABLED_LOCALES.map((locale) => getTranslator({ locale, namespace: "Blog.AuthorDetail" })),
    ]);
  }, MODULE_LOAD_TIMEOUT_MS);
  beforeEach(async () => {
    const [author] = await db.insert(userTable).values({ email: `content-source-${crypto.randomUUID()}@example.test` }).returning();
    authorId = author.id;
    const slug = `content-public-${crypto.randomUUID()}`;
    const [published] = await db.insert(cmsEntryTable).values([
      { collection: "blog", title: "Public source fixture", slug, locale: DEFAULT_LOCALE,
        status: "published", content: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "BODY_SENTINEL" }] }] },
        fields: {}, createdBy: authorId },
      { collection: "blog", title: "Private source fixture", slug: `content-draft-${crypto.randomUUID()}`, locale: DEFAULT_LOCALE,
        status: "draft", content: { type: "doc", content: [] }, fields: {}, createdBy: authorId },
    ]).returning();
    const tagSlug = `content-tag-${crypto.randomUUID()}`;
    const [tag] = await db.insert(cmsTagTable).values({ name: tagSlug, slug: tagSlug, locale: DEFAULT_LOCALE, createdBy: authorId }).returning();
    tagId = tag.id;
    await db.insert(cmsEntryTagTable).values({ entryId: published.id, tagId });
    if (translationLocale) {
      await db.insert(cmsTagTable).values({ name: `Localized ${tagSlug}`, slug: tagSlug, description: "Localized description", locale: translationLocale, createdBy: authorId });
      const [translation] = await db.insert(cmsEntryTable).values({
        collection: "blog", title: "Translated source fixture", slug, locale: translationLocale,
        status: "published", content: { type: "doc", content: [] }, fields: {}, createdBy: authorId,
      }).returning();
      await db.insert(cmsEntryTagTable).values({ entryId: translation.id, tagId });
    }
  });
  afterEach(async () => {
    await db.delete(cmsEntryTable).where(eq(cmsEntryTable.createdBy, authorId));
    await db.delete(cmsTagTable).where(eq(cmsTagTable.createdBy, authorId));
    await db.delete(userTable).where(eq(userTable.id, authorId));
  });
  test("enumerates light published summaries and retains drafts only as unmapped admin candidates", async () => {
    const publicResult = await collectCmsSource({ collection: "blog", source: { id: "blog", kind: "cms" }, audience: "public",
      budget: { deadlineAt: Date.now() + SEO_DIRECTORY_DEADLINE_MS, now: Date.now, bytes: 0, candidates: 0 } });
    expect(publicResult.state).toEqual({ sourceId: "blog", state: "complete" });
    const publicItem = publicResult.items.find((item) => item.facts.title === "Public source fixture");
    expect(publicItem?.facts).toMatchObject({ contentPresence: "unknown", route: { state: "served", rendition: "real" } });
    expect(publicResult.items.some((item) => item.facts.title === "Private source fixture")).toBe(false);
    expect(JSON.stringify(publicResult)).not.toContain("BODY_SENTINEL");
    const canonical = publicItem?.article?.tags.find((tag) => tag.id === tagId);
    expect(canonical).toBeDefined();
    if (translationLocale) {
      const translated = publicResult.items.find((item) => item.facts.title === "Translated source fixture");
      expect(translated?.article?.tags).toContainEqual({ id: tagId, slug: canonical!.slug, label: `Localized ${canonical!.label}`, description: "Localized description" });
    }
    const admin = await collectCmsSource({ collection: "blog", source: { id: "blog", kind: "cms" }, audience: "admin",
      budget: { deadlineAt: Date.now() + SEO_DIRECTORY_DEADLINE_MS, now: Date.now, bytes: 0, candidates: 0 } });
    expect(admin.state).toEqual({ sourceId: "blog", state: "complete" });
    expect(admin.items.find((item) => item.facts.title === "Private source fixture")?.facts).toMatchObject({ publication: { state: "draft" }, route: { state: "unmapped" } });
  });
});
