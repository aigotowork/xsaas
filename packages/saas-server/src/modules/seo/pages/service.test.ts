import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import type { ContentPageFactsResult } from "@xsaas/saas-server/modules/content/index.ts";
import { seoDependencies } from "@xsaas/saas-server/modules/content/tests/fixtures.ts";
import type { PageFacts } from "./contracts";

const mocks = vi.hoisted(() => ({ collect: vi.fn(), authorize: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@xsaas/app/config/seo.ts", () => ({ SEO_INDEXING_ENABLED: true }));
vi.mock("@xsaas/i18n/translator.ts", () => ({ getMessages: vi.fn(async () => ({ description: () => "Site description" })) }));
vi.mock("@xsaas/app/config/constants/seo.ts", async (importOriginal) => ({
  ...await importOriginal<typeof import("@xsaas/app/config/constants/seo.ts")>(), SEO_DIRECTORY_MAX_LIGHTWEIGHT_BYTES: 4096,
}));
const { createSeoPageService } = await import("./service");
const { readAdminDirectoryBasis, readAdminInventory, readAdminPage, readPublicDirectoryBasis } = createSeoPageService(seoDependencies({ readContentFacts: mocks.collect, requireAdmin: mocks.authorize, now: () => Date.now() }));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.authorize.mockResolvedValue(undefined);
  mocks.collect.mockResolvedValue(result([page("one")]));
});
afterEach(() => vi.useRealTimers());

describe("SEO directory service", () => {
  test("authorizes before reading admin facts or diagnostics", async () => {
    mocks.authorize.mockRejectedValue(new Error("Forbidden"));
    await expect(readAdminDirectoryBasis()).rejects.toThrow("Forbidden");
    expect(mocks.collect).not.toHaveBeenCalled();
  });

  test("public reads do not invoke the admin/auth path", async () => {
    const basis = await readPublicDirectoryBasis();
    expect(mocks.authorize).not.toHaveBeenCalled();
    expect(mocks.collect).toHaveBeenCalledWith({ audience: "public", deadlineAt: expect.any(Number) });
    expect(basis.directory.pages).toHaveLength(1);
  });

  test("passes explicit llms exclusions with the same read rather than relisting content", async () => {
    const facts = page("excluded");
    mocks.collect.mockResolvedValue({ ...result([facts]), llmsExcludedCandidates: [facts.candidate] });
    const basis = await readPublicDirectoryBasis();
    expect(basis.llmsExcludedCandidates).toEqual([facts.candidate]);
    expect(basis.directory.pages).toHaveLength(1);
    expect(mocks.collect).toHaveBeenCalledOnce();
  });

  test("keeps a thrown provider unknown and refuses to prove a missing detail", async () => {
    mocks.collect.mockRejectedValue(new Error("D1 unavailable"));
    const inventory = await readAdminInventory({ query: { offset: 0, limit: 10 } });
    expect(inventory.total).toEqual({ state: "unknown", observed: 0, reason: "incomplete" });
    await expect(readAdminPage({ candidate: page("missing").candidate })).rejects.toMatchObject({ cause: { code: "seo.source_unavailable", retryable: true } });
  });

  test("returns null for a missing candidate only after a complete read", async () => {
    await expect(readAdminPage({ candidate: page("missing").candidate })).resolves.toBeNull();
  });

  test("does not accept an external editor URL or a repository traversal", async () => {
    const facts = page("one");
    mocks.collect.mockResolvedValue({ ...result([facts]), locators: [{ candidate: facts.candidate, editorPath: "https://attacker.test/edit", repositoryPath: "../secrets" }] });
    const basis = await readAdminDirectoryBasis();
    expect(basis.rows[0].locator).toBeUndefined();
    expect(basis.directory.completeness).toBe("incomplete");
    expect(basis.directory.diagnostics).toContainEqual({ code: "directory.invalid_facts" });
  });

  test("counts final SEO rows against the same lightweight byte budget", async () => {
    const pages = Array.from({ length: 5 }, (_, index) => page(`page-${index}`));
    mocks.collect.mockResolvedValue(result(pages));
    const basis = await readAdminDirectoryBasis();
    expect(basis.rows.length).toBeGreaterThan(0);
    expect(basis.rows.length).toBeLessThan(pages.length);
    expect(basis.directory.pages).toEqual(basis.rows.map((row) => row.page));
    expect(basis.directory.diagnostics).toContainEqual({ code: "directory.byte_budget_exceeded" });
  });

  test("ends a hanging source at the directory deadline without caching an empty success", async () => {
    vi.useFakeTimers();
    mocks.collect.mockImplementation(() => new Promise(() => {}));
    const pending = readPublicDirectoryBasis();
    await vi.advanceTimersByTimeAsync(5001);
    const basis = await pending;
    expect(basis.directory.completeness).toBe("incomplete");
    expect(basis.directory.diagnostics).toContainEqual({ code: "directory.deadline_exceeded" });
    expect(basis.directory.sources[0]).toMatchObject({ state: "failed", failureCode: "deadline-exceeded" });
  });
});

function result(pages: readonly PageFacts[]): ContentPageFactsResult {
  return { pages, sources: [{ sourceId: "files", state: "complete" }], locators: [], diagnostics: [], configurationRevision: "fixture", contentRelease: "fixture" };
}

function page(id: string): PageFacts {
  return {
    candidate: { source: { kind: "mdx", sourceId: "files", recordId: id }, contentLocale: DEFAULT_LOCALE },
    title: id, description: "A source description", collection: "docs", translationGroupId: id, kind: "docs-article",
    publication: { state: "published" }, access: "public", contentPresence: "unknown", seo: {},
    route: { state: "served", key: { pathname: `/docs/${id}`, locale: DEFAULT_LOCALE }, contentLocale: DEFAULT_LOCALE, rendition: "real" },
  };
}
