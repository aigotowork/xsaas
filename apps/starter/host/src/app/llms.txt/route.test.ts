import { beforeEach, expect, test, vi } from "vitest";
import { CACHE_TAGS } from "@xsaas/saas-cloudflare/runtime/cache.ts";
import { LLMS_DESCRIBED_BY_LINK } from "@xsaas/saas-server/modules/content/representations/index.ts";

const { build } = vi.hoisted(() => ({ build: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@xsaas/saas-server/composition/seo/index.ts", () => ({ createApplicationSeoPageService: () => ({}) }));
vi.mock("@xsaas/saas-server/modules/content/discovery/index.ts", () => ({ buildContentLlmsTxt: build }));
const { GET } = await import("./route");
beforeEach(() => { vi.clearAllMocks(); });

test("serves the source-neutral directory and retains CMS invalidation dependencies", async () => {
  build.mockResolvedValue("# Content\n");
  const response = await GET();
  expect(await response.text()).toBe("# Content\n");
  expect(response.headers.get("content-type")).toContain("text/plain");
  expect(response.headers.get("link")).toBe(LLMS_DESCRIBED_BY_LINK);
  expect(response.headers.get("cache-tag")).toBe([CACHE_TAGS.cmsNavigation("docs"), CACHE_TAGS.cmsCollection("docs"), CACHE_TAGS.cmsCollection("blog")].join(","));
});

test("fails closed when the directory is unavailable", async () => {
  build.mockRejectedValue(new Error("unavailable"));
  const response = await GET();
  expect(response.status).toBe(503);
  expect(response.headers.get("cache-control")).toBe("no-store");
});
