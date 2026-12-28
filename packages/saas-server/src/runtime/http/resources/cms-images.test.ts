/** @aiPurpose Cover CMS image HTTP admission and the injected native reader boundary. */
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { CmsImageReader, CmsImageReadResult } from "@xsaas/saas-server/modules/cms/media/contracts.ts";
import type { RateLimitConfig } from "@xsaas/saas-cloudflare/runtime/with-rate-limit.ts";
import { CMS_IMAGES_BASE_PATH } from "@xsaas/app/config/constants.ts";
import { CMS_IMAGE_CACHE_CONTROL } from "@xsaas/saas-server/runtime/policy/cache/cache-control.ts";
import { CACHE_TAGS, formatCacheTagHeader } from "@xsaas/saas-server/runtime/policy/cache/cache-tags.ts";
import { RATE_LIMITS } from "@xsaas/saas-cloudflare/runtime/with-rate-limit.ts";

const transport = vi.hoisted(() => ({
  enabled: true,
  getIP: vi.fn<(headers: Headers) => Promise<string | null>>(),
  withRateLimit: vi.fn<(action: () => Promise<Response>, config: RateLimitConfig) => Promise<Response>>(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@xsaas/app/config/cms.ts", () => ({
  get CMS_ENABLED() {
    return transport.enabled;
  },
}));
vi.mock("@xsaas/saas-server/runtime/utils/http/get-IP.ts", () => ({ getIP: transport.getIP }));
vi.mock("@xsaas/saas-cloudflare/runtime/with-rate-limit.ts", () => ({
  RATE_LIMITS: {
    CMS_IMAGES_API: { identifier: "cms-images-test", limit: 3, windowInSeconds: 11 },
  },
  withRateLimit: transport.withRateLimit,
}));

import { GET } from "./cms-images";

beforeEach(() => {
  transport.enabled = true;
  transport.getIP.mockReset().mockResolvedValue("203.0.113.10");
  transport.withRateLimit.mockReset().mockImplementation(async (action) => action());
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("CMS image HTTP adapter", () => {
  test("returns uncached 404 without acquiring the reader or rate dependencies when disabled", async () => {
    transport.enabled = false;
    const { createImageReader, readImage } = createReaderFixture();
    const response = await GET({
      request: new Request("https://example.test/api/cms-images/test"),
      path: "test",
      createImageReader,
    });
    expect(response.status).toBe(404);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.text()).toBe("");
    expect(transport.getIP).not.toHaveBeenCalled();
    expect(transport.withRateLimit).not.toHaveBeenCalled();
    expect(createImageReader).not.toHaveBeenCalled();
    expect(readImage).not.toHaveBeenCalled();
  });

  test.each([
    { path: "", parts: [""] },
    { path: `${CMS_IMAGES_BASE_PATH}//../%2F.png`, parts: [CMS_IMAGES_BASE_PATH, "", "..", "%2F.png"] },
    { path: `${CMS_IMAGES_BASE_PATH}/collection/image name.png/`, parts: [CMS_IMAGES_BASE_PATH, "collection", "image name.png", ""] },
  ])("passes the decoded path unchanged to the native reader: $path", async ({ path, parts }) => {
    const { createImageReader, readImage } = createReaderFixture();
    await GET({ request: new Request("https://example.test/api/cms-images/test"), path, createImageReader });

    expect(createImageReader).toHaveBeenCalledExactlyOnceWith();
    expect(readImage).toHaveBeenCalledExactlyOnceWith({ path: parts });
  });

  test.each([
    { kind: "refused", status: 400, error: "Invalid image path" },
    { kind: "refused", status: 403, error: "Access denied: Not a CMS image" },
    { kind: "refused", status: 404, error: "Image not found" },
    { kind: "refused", status: 500, error: "R2 bucket not configured" },
  ] satisfies Array<Extract<CmsImageReadResult, { kind: "refused" }>>)("maps native refusal $status", async (result) => {
    const { createImageReader, readImage } = createReaderFixture();
    readImage.mockResolvedValue(result);
    const response = await GET({
      request: new Request("https://example.test/api/cms-images/test"),
      path: "test",
      createImageReader,
    });

    expect(response.status).toBe(result.status);
    expect(await response.json()).toEqual({ error: result.error });
    expect(response.headers.get("Cache-Control")).toBeNull();
    expect(response.headers.get("Cache-Tag")).toBeNull();
  });

  test.each(["\"image-etag\"", ""])("streams the native body with every image header and ETag %s", async (httpEtag) => {
    const { createImageReader, readImage } = createReaderFixture();
    const key = `${CMS_IMAGES_BASE_PATH}/collection/image.png`;
    const bytes = new Uint8Array([137, 80, 78, 71]);
    const uploaded = new Date("2026-01-02T03:04:05Z");
    readImage.mockResolvedValue({
      kind: "image",
      key,
      contentType: "image/png",
      object: {
        body: new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(bytes);
            controller.close();
          },
        }),
        contentType: undefined,
        httpEtag,
        uploaded,
      },
    });
    const response = await GET({
      request: new Request("https://example.test/api/cms-images/test"),
      path: key,
      createImageReader,
    });

    expect(response.status).toBe(200);
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(bytes);
    expect(Object.fromEntries(response.headers)).toEqual({
      "content-type": "image/png",
      "cache-control": CMS_IMAGE_CACHE_CONTROL,
      "cache-tag": formatCacheTagHeader([CACHE_TAGS.cmsMedia(key)]),
      etag: httpEtag,
      "last-modified": uploaded.toUTCString(),
      "x-content-type-options": "nosniff",
    });
  });

  test.each(["image/svg+xml", "Image/SVG+XML; charset=utf-8"])("serves %s with a sandboxed document policy and attachment disposition", async (contentType) => {
    const { createImageReader, readImage } = createReaderFixture();
    const key = `${CMS_IMAGES_BASE_PATH}/collection/logo.svg`;
    readImage.mockResolvedValue({
      kind: "image",
      key,
      contentType,
      object: {
        body: new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(new TextEncoder().encode("<svg xmlns=\"http://www.w3.org/2000/svg\"/>"));
            controller.close();
          },
        }),
        contentType: undefined,
        httpEtag: "\"svg-etag\"",
        uploaded: new Date("2026-01-02T03:04:05Z"),
      },
    });
    const response = await GET({
      request: new Request("https://example.test/api/cms-images/test"),
      path: key,
      createImageReader,
    });

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe(contentType);
    expect(response.headers.get("Content-Security-Policy")).toBe("default-src 'none'; style-src 'unsafe-inline'; sandbox");
    expect(response.headers.get("Content-Disposition")).toBe("attachment");
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
  });

  test.each(["203.0.113.42", null])("supplies the request headers and explicit trusted IP %s to the limiter", async (clientIp) => {
    const { createImageReader } = createReaderFixture();
    const request = new Request("https://example.test/api/cms-images/test");
    transport.getIP.mockResolvedValue(clientIp);
    await GET({ request, path: "test", createImageReader });

    expect(transport.getIP).toHaveBeenCalledExactlyOnceWith(request.headers);
    expect(transport.withRateLimit).toHaveBeenCalledExactlyOnceWith(expect.any(Function), {
      ...RATE_LIMITS.CMS_IMAGES_API,
      clientIp,
    });
  });

  test("leaves limiter refusal outside the image failure boundary and does not acquire the reader", async () => {
    const { createImageReader, readImage } = createReaderFixture();
    const error = new Error("Rate limit exceeded");
    transport.withRateLimit.mockRejectedValue(error);
    const log = vi.spyOn(console, "error").mockImplementation(() => {});

    await expect(GET({
      request: new Request("https://example.test/api/cms-images/test"),
      path: "test",
      createImageReader,
    })).rejects.toBe(error);
    expect(createImageReader).not.toHaveBeenCalled();
    expect(readImage).not.toHaveBeenCalled();
    expect(log).not.toHaveBeenCalled();
  });

  test("leaves IP lookup failure outside the image failure boundary", async () => {
    const { createImageReader } = createReaderFixture();
    const error = new Error("IP lookup failed");
    transport.getIP.mockRejectedValue(error);
    const log = vi.spyOn(console, "error").mockImplementation(() => {});

    await expect(GET({
      request: new Request("https://example.test/api/cms-images/test"),
      path: "test",
      createImageReader,
    })).rejects.toBe(error);
    expect(transport.withRateLimit).not.toHaveBeenCalled();
    expect(createImageReader).not.toHaveBeenCalled();
    expect(log).not.toHaveBeenCalled();
  });

  test.each(["factory", "reader"])("maps a %s exception to the existing safe image failure", async (stage) => {
    const { createImageReader, readImage } = createReaderFixture();
    const error = new Error("Storage unavailable");
    if (stage === "factory") {
      createImageReader.mockImplementation(() => {
        throw error;
      });
    } else {
      readImage.mockRejectedValue(error);
    }
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const response = await GET({
      request: new Request("https://example.test/api/cms-images/test"),
      path: "test",
      createImageReader,
    });

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: "Failed to serve image" });
    expect(log).toHaveBeenCalledExactlyOnceWith("Error serving CMS image from R2:", error);
  });
});

function createReaderFixture() {
  const readImage = vi.fn<CmsImageReader["readImage"]>().mockResolvedValue({
    kind: "refused",
    status: 404,
    error: "Image not found",
  });
  const createImageReader = vi.fn<() => CmsImageReader>().mockReturnValue({ readImage });
  return { createImageReader, readImage };
}
