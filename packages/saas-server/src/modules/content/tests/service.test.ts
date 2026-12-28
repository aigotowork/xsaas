import { expect, test, vi } from "vitest";
import { DEFAULT_LOCALE, ENABLED_LOCALES } from "@xsaas/app/config/i18n/config.ts";
import type { PageFacts } from "@xsaas/saas-server/modules/seo/pages/contracts.ts";
import { createContentService } from "../service";
import { contentDependencies, fileConfig } from "./fixtures";

vi.mock("server-only", () => ({}));

test("independent configurations remain isolated", async () => {
  const enabled = createContentService(contentDependencies());
  const config = fileConfig();
  config.collections.blog.enabled = false;
  const disabled = createContentService(contentDependencies({ config }));
  expect(await enabled.listCollection({ collection: "blog", locale: DEFAULT_LOCALE })).toMatchObject({ kind: "ready", items: [] });
  expect(await disabled.listCollection({ collection: "blog", locale: DEFAULT_LOCALE })).toEqual({ kind: "disabled" });
  expect(await enabled.listCollection({ collection: "blog", locale: DEFAULT_LOCALE })).toMatchObject({ kind: "ready" });
});

test("admin denial happens before diagnostics or any source read", async () => {
  const collectCodePageFacts = vi.fn(async () => []);
  const collectBlogPageFacts = vi.fn(async () => []);
  const dependencies = contentDependencies({ requireAdmin: vi.fn(async () => { throw new Error("FORBIDDEN"); }), pageFacts: { collectCodePageFacts, collectBlogPageFacts } });
  const service = createContentService(dependencies);
  await expect(service.collectPageFacts({ audience: "admin", deadlineAt: Date.now() + 5000 })).rejects.toThrow("FORBIDDEN");
  expect(dependencies.files.readDiagnostics).not.toHaveBeenCalled();
  expect(dependencies.cms.collect).not.toHaveBeenCalled();
  expect(collectCodePageFacts).not.toHaveBeenCalled();
  expect(collectBlogPageFacts).not.toHaveBeenCalled();
});

test("a later admin collection read checks live access before consulting the cached basis", async () => {
  const requireAdmin = vi.fn(async () => undefined);
  const dependencies = contentDependencies({ requireAdmin });
  const service = createContentService(dependencies);
  await service.listCollection({ collection: "blog", locale: DEFAULT_LOCALE, audience: "admin" });
  const reads = vi.mocked(dependencies.files.readDiagnostics).mock.calls.length;
  requireAdmin.mockRejectedValue(new Error("FORBIDDEN"));
  await expect(service.listCollection({ collection: "blog", locale: DEFAULT_LOCALE, audience: "admin" })).rejects.toThrow("FORBIDDEN");
  expect(dependencies.files.readDiagnostics).toHaveBeenCalledTimes(reads);
});

test("CMS disabled with a selected CMS source is a configuration error without provider I/O", async () => {
  const dependencies = contentDependencies();
  dependencies.config.collections.blog.sources = [{ id: "cms", kind: "cms" }];
  const service = createContentService(dependencies);
  expect(await service.listCollection({ collection: "blog", locale: DEFAULT_LOCALE })).toMatchObject({ kind: "failure", source: { state: "configuration-error" } });
  expect(dependencies.cms.collect).not.toHaveBeenCalled();
});

test("the injected clock and caller deadline control completeness", async () => {
  const service = createContentService(contentDependencies({ now: () => 5000 }));
  const result = await service.collectPageFacts({ audience: "public", deadlineAt: 4000 });
  expect(result.diagnostics).toContainEqual({ code: "directory.deadline_exceeded" });
  expect(result.sources.some((source) => source.state === "failed")).toBe(true);
});

test("a file-only service keeps unselected page contributors disabled", async () => {
  const dependencies = contentDependencies({ pageFacts: undefined });
  const service = createContentService(dependencies);
  const result = await service.collectPageFacts({ audience: "public", deadlineAt: Date.now() + 5000 });

  expect(result.pages).toEqual([]);
  expect(result.sources).toEqual(expect.arrayContaining([
    { sourceId: "code", state: "disabled", disabledReason: "unselected" },
    { sourceId: "blog-derived", state: "disabled", disabledReason: "unselected" },
  ]));
  expect(result.sources.some((source) => source.state === "failed")).toBe(false);
  expect(dependencies.cms.collect).not.toHaveBeenCalled();
  expect(dependencies.files.readDiagnostics).not.toHaveBeenCalled();
  expect(await service.listCollection({ collection: "docs", locale: DEFAULT_LOCALE })).toMatchObject({ kind: "ready", items: [] });
});

test("selected page facts are lazy and isolated between service scopes", async () => {
  const firstPage = publicationPage("first");
  const secondPage = publicationPage("second");
  const firstCode = vi.fn(async () => [firstPage]);
  const secondCode = vi.fn(async () => [secondPage]);
  const firstBlog = vi.fn(async () => []);
  const secondBlog = vi.fn(async () => []);
  const first = createContentService(contentDependencies({ pageFacts: { collectCodePageFacts: firstCode, collectBlogPageFacts: firstBlog } }));
  const second = createContentService(contentDependencies({ pageFacts: { collectCodePageFacts: secondCode, collectBlogPageFacts: secondBlog } }));
  expect(firstCode).not.toHaveBeenCalled();
  expect(secondCode).not.toHaveBeenCalled();
  expect(firstBlog).not.toHaveBeenCalled();
  expect(secondBlog).not.toHaveBeenCalled();

  const [firstResult, secondResult] = await Promise.all([
    first.collectPageFacts({ audience: "public", deadlineAt: Date.now() + 5000 }),
    second.collectPageFacts({ audience: "public", deadlineAt: Date.now() + 5000 }),
  ]);
  expect(firstResult.pages).toEqual([firstPage]);
  expect(secondResult.pages).toEqual([secondPage]);
  expect(firstCode).toHaveBeenCalledOnce();
  expect(secondCode).toHaveBeenCalledOnce();
  expect(firstBlog).toHaveBeenCalledTimes(ENABLED_LOCALES.length);
  expect(secondBlog).toHaveBeenCalledTimes(ENABLED_LOCALES.length);
  expect(firstResult.sources).toContainEqual({ sourceId: "code", state: "complete" });
  expect(firstResult.sources).toContainEqual({ sourceId: "blog-derived", state: "complete" });
});

test("a disabled blog never calls its selected contributor", async () => {
  const config = fileConfig();
  config.collections.blog.enabled = false;
  const collectBlogPageFacts = vi.fn(async () => []);
  const service = createContentService(contentDependencies({ config, pageFacts: { collectBlogPageFacts } }));
  const result = await service.collectPageFacts({ audience: "public", deadlineAt: Date.now() + 5000 });

  expect(collectBlogPageFacts).not.toHaveBeenCalled();
  expect(result.sources).toContainEqual({ sourceId: "blog-derived", state: "disabled", disabledReason: "unselected" });
});

function publicationPage(id: string): PageFacts {
  return {
    candidate: { source: { kind: "code", sourceId: "code", recordId: id }, contentLocale: DEFAULT_LOCALE },
    translationGroupId: id, collection: "pages", kind: "static", publication: { state: "published" }, access: "public",
    route: { state: "served", key: { pathname: `/${id}`, locale: DEFAULT_LOCALE }, contentLocale: DEFAULT_LOCALE, rendition: "real" },
    title: id, contentPresence: "present", seo: {},
  };
}
