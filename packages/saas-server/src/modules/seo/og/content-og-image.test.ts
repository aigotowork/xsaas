import { beforeEach, describe, expect, test, vi } from "vitest";
import { CACHE_TAGS } from "@xsaas/saas-server/runtime/policy/cache/cache-tags.ts";
import { DEFAULT_LOCALE, ENABLED_LOCALES } from "@xsaas/app/config/i18n/config.ts";
import { DOCS_BASE_PATH, DOCS_SLUG } from "@xsaas/saas-server/modules/cms/navigation/index.ts";

const mocks = vi.hoisted(() => ({ route: vi.fn(), seo: vi.fn(), card: vi.fn(), section: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("./translated-og-image", () => ({ renderOgImageWithLocalizedEyebrow: mocks.card, renderTranslatedOgImage: mocks.section }));
const { renderDocsOgImage } = await import("./content-og-image");
const cacheTags = [CACHE_TAGS.cmsNavigation(DOCS_SLUG), CACHE_TAGS.cmsRedirect(DOCS_SLUG), CACHE_TAGS.cmsCollection(DOCS_SLUG)];

beforeEach(() => {
  vi.clearAllMocks();
  mocks.seo.mockResolvedValue({ contentLocale: DEFAULT_LOCALE, social: { title: "Resolved title", description: "Resolved description" } });
});

describe("source-neutral Docs cards", () => {
  test("uses the same content facts, final copy and real language as a fallback page", async () => {
    const facts = { candidate: { contentLocale: DEFAULT_LOCALE }, publication: { state: "published" }, access: "public" };
    const group = [facts];
    mocks.route.mockResolvedValue({ kind: "page", value: { facts, group } });
    const locale = ENABLED_LOCALES.find((value) => value !== DEFAULT_LOCALE) ?? DEFAULT_LOCALE;
    await renderDocsOgImage({ docs: { resolveRoute: mocks.route }, seo: { resolveContentPageSeo: mocks.seo }, locale, slugParts: ["guides", "billing"] });
    expect(mocks.route).toHaveBeenCalledWith({ pathname: `${DOCS_BASE_PATH}/guides/billing`, locale });
    expect(mocks.seo).toHaveBeenCalledWith({ page: facts, group });
    expect(mocks.card).toHaveBeenCalledWith({ locale: DEFAULT_LOCALE, title: "Resolved title", description: "Resolved description", eyebrow: "docs", cacheTags });
  });

  test.each(["root", "not-found", "redirect", "failure"])("uses a tagged section card for %s without exposing content", async (kind) => {
    mocks.route.mockResolvedValue({ kind });
    await renderDocsOgImage({ docs: { resolveRoute: mocks.route }, seo: { resolveContentPageSeo: mocks.seo }, locale: DEFAULT_LOCALE, slugParts: ["missing"] });
    expect(mocks.section).toHaveBeenCalledWith({ locale: DEFAULT_LOCALE, namespace: "Client.Docs.meta", eyebrow: "docs", cacheTags });
    expect(mocks.card).not.toHaveBeenCalled();
    expect(mocks.seo).not.toHaveBeenCalled();
  });

  test("does not use draft content for a card", async () => {
    mocks.route.mockResolvedValue({ kind: "page", value: { facts: { publication: { state: "draft" }, access: "public" } } });
    await renderDocsOgImage({ docs: { resolveRoute: mocks.route }, seo: { resolveContentPageSeo: mocks.seo }, locale: DEFAULT_LOCALE, slugParts: ["draft"] });
    expect(mocks.section).toHaveBeenCalledOnce();
    expect(mocks.seo).not.toHaveBeenCalled();
  });

  test("uses the section card when the source throws", async () => {
    mocks.route.mockRejectedValue(new Error("source unavailable"));
    await renderDocsOgImage({ docs: { resolveRoute: mocks.route }, seo: { resolveContentPageSeo: mocks.seo }, locale: DEFAULT_LOCALE });
    expect(mocks.section).toHaveBeenCalledOnce();
  });

  test("rejects a path traversal before reading any content", async () => {
    await renderDocsOgImage({ docs: { resolveRoute: mocks.route }, seo: { resolveContentPageSeo: mocks.seo }, locale: DEFAULT_LOCALE, slugParts: ["..", "private"] });
    expect(mocks.route).not.toHaveBeenCalled();
    expect(mocks.section).toHaveBeenCalledOnce();
  });
});
