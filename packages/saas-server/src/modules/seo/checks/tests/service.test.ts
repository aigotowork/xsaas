/** @aiPurpose Verify admin guards and one-basis preparation before any public check side effects. */
import { beforeEach, expect, test, vi } from "vitest";
import { makeInput, makePage, makeSnapshot, TEST_CONTEXT } from "./fixtures";

const { requireAdminMock, readBasisMock, rateLimitMock } = vi.hoisted(() => ({
  requireAdminMock: vi.fn(), readBasisMock: vi.fn(), rateLimitMock: vi.fn(),
}));
vi.mock("server-only", () => ({}));
const { createSeoCheckService } = await import("../service");
const { prepareInput: prepareAdminSeoCheckInput, checkPages: runAdminSeoResponseCheck, checkSitemap: runAdminSeoSitemapCheck } = createSeoCheckService({
  pages: { readAdminDirectoryBasis: readBasisMock }, requireAdmin: requireAdminMock, checkRateLimit: rateLimitMock, now: Date.now,
  rateLimitExceeded: () => new Error("Rate limit exceeded"),
  transport: { now: Date.now, fetchOrigin: "https://example.test", runtimeKind: "worker", fetch: vi.fn() },
});

beforeEach(() => {
  vi.clearAllMocks();
  requireAdminMock.mockResolvedValue({ userId: "fixture-admin" });
  rateLimitMock.mockResolvedValue({ success: true });
});

test("rejects unauthenticated preparation and checks before any source or limiter I/O", async () => {
  requireAdminMock.mockRejectedValue(new Error("NOT_AUTHORIZED"));
  await expect(prepareAdminSeoCheckInput()).rejects.toThrow("NOT_AUTHORIZED");
  await expect(runAdminSeoSitemapCheck()).rejects.toThrow("NOT_AUTHORIZED");
  expect(readBasisMock).not.toHaveBeenCalled();
  expect(rateLimitMock).not.toHaveBeenCalled();
});

test("reuses a server-owned basis and reads a missing basis exactly once", async () => {
  const page = makePage();
  const basis = { directory: makeSnapshot([page]), context: TEST_CONTEXT, rows: [{ page, seo: makeInput([page]).resolutions[0], conflicts: [] }] };
  const provided = await prepareAdminSeoCheckInput({ basis });
  expect(provided.pages).toEqual([page]);
  expect(readBasisMock).not.toHaveBeenCalled();
  readBasisMock.mockResolvedValue(basis);
  expect((await prepareAdminSeoCheckInput()).resolutions).toEqual(provided.resolutions);
  expect(readBasisMock).toHaveBeenCalledTimes(1);
});

test("rejects oversized client selections and a spent admin bucket without preparing sources", async () => {
  const page = makePage();
  if (page.route.state === "unmapped") {
    throw new Error("Fixture requires a PageKey");
  }
  await expect(runAdminSeoResponseCheck({ pages: Array.from({ length: 9 }, () => page.route.state === "unmapped" ? { pathname: "/", locale: page.candidate.contentLocale } : page.route.key) })).rejects.toThrow();
  expect(readBasisMock).not.toHaveBeenCalled();
  rateLimitMock.mockResolvedValue({ success: false, reset: Math.floor(Date.now() / 1000) + 60 });
  await expect(runAdminSeoResponseCheck({ pages: [page.route.key] })).rejects.toThrow("Rate limit exceeded");
  expect(rateLimitMock).toHaveBeenCalledTimes(1);
  expect(readBasisMock).not.toHaveBeenCalled();
});
