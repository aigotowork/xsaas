/** @aiPurpose Keep traversal refusals ahead of object storage and retain valid native image reads. */
import { afterEach, expect, test, vi } from "vitest";
import { CMS_IMAGES_BASE_PATH } from "@xsaas/app/config/constants.ts";
import type { CmsImageObject } from "./contracts";
import { createCmsImageReader } from "./images";

vi.mock("server-only", () => ({}));

afterEach(() => {
  vi.restoreAllMocks();
});

test.each([
  { path: [CMS_IMAGES_BASE_PATH, "docs", "..", "cover.png"] },
  { path: [CMS_IMAGES_BASE_PATH, "docs", "..cover.png"] },
  { path: [CMS_IMAGES_BASE_PATH, "docs", "", "cover.png"] },
])("refuses an ambiguous image path before reading object storage: %j", async ({ path }) => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  const readObject = vi.fn(async () => null);
  const reader = createCmsImageReader({ configured: () => true, readObject });

  await expect(reader.readImage({ path })).resolves.toEqual({ kind: "refused", status: 400, error: "Invalid path" });
  expect(readObject).not.toHaveBeenCalled();
});

test("a valid nested key reaches object storage unchanged", async () => {
  const object: CmsImageObject = {
    body: new ReadableStream<Uint8Array>(), contentType: "image/png", httpEtag: '"image-etag"', uploaded: new Date("2026-01-02T03:04:05.000Z"),
  };
  const readObject = vi.fn(async () => object);
  const reader = createCmsImageReader({ configured: () => true, readObject });
  const key = `${CMS_IMAGES_BASE_PATH}/docs/cover.final.png`;

  await expect(reader.readImage({ path: [CMS_IMAGES_BASE_PATH, "docs", "cover.final.png"] }))
    .resolves.toEqual({ kind: "image", object, contentType: "image/png", key });
  expect(readObject).toHaveBeenCalledExactlyOnceWith(key);
});
