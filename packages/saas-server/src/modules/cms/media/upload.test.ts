/** @aiPurpose Pin image-byte admission and object-before-row persistence through the public CMS uploader. */
import { afterEach, expect, test, vi } from "vitest";
import { CMS_IMAGE_MAX_FILE_SIZE } from "@xsaas/app/config/constants.ts";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { getCmsImagePublicUrl, type CmsMedia } from "@xsaas/saas-server/modules/cms/model/index.ts";
import type { CmsMediaRepo } from "@xsaas/saas-server/modules/cms/repository/index.ts";
import type { CmsMediaObjects } from "./contracts";
import { createCmsImageUploader } from "./upload";
import { getCmsImageR2Key } from "./cms-images";

const PNG_BYTES = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO2ZP1cAAAAASUVORK5CYII=", "base64");
const UPLOAD_DATE = new Date("2026-01-02T03:04:05.000Z");
const UPLOADED_BY = "cms-upload-user";
const COLLECTION = "blog";

vi.mock("server-only", () => ({}));

afterEach(() => {
  vi.restoreAllMocks();
});

test("detected PNG bytes override the declared MIME and reach object storage before the media row", async () => {
  const fixture = createUploadFixture();
  const file = new File([PNG_BYTES], "../cover photo.svg", { type: "image/svg+xml" });
  const result = await fixture.uploader.uploadImage({ file, collection: COLLECTION, uploadedBy: UPLOADED_BY });

  expect(fixture.events).toEqual(["object", "row"]);
  expect(fixture.objects.put).toHaveBeenCalledWith(expect.objectContaining({
    key: result.key,
    contentType: "image/png",
    metadata: {
      originalFilename: file.name,
      uploadedBy: UPLOADED_BY,
      uploadedAt: UPLOAD_DATE.toISOString(),
      detectedMimeType: "image/png",
      collection: COLLECTION,
      width: "1",
      height: "1",
    },
  }));
  expect(result.key).toMatch(/upload-id-.*\.png$/);
  expect(fixture.store.insertMedia).toHaveBeenCalledWith({
    fileName: file.name, mimeType: "image/png", sizeInBytes: file.size, bucketKey: result.key,
    uploadedBy: UPLOADED_BY, width: 1, height: 1,
  });
  expect(result).toEqual({ success: true, key: result.key, url: getCmsImagePublicUrl(result.key), mediaId: "cms-upload-media" });
});

test("SVG marker admission stores no fixed dimensions", async () => {
  const fixture = createUploadFixture();
  const file = new File(['<svg xmlns="http://www.w3.org/2000/svg"><title>CMS upload</title></svg>'], "cover.svg", { type: "image/svg+xml" });
  await fixture.uploader.uploadImage({ file, collection: COLLECTION, uploadedBy: UPLOADED_BY });

  expect(fixture.events).toEqual(["object", "row"]);
  expect(fixture.objects.put).toHaveBeenCalledWith(expect.objectContaining({
    contentType: "image/svg+xml",
  }));
  expect(fixture.objects.put.mock.calls[0][0].metadata).not.toHaveProperty("width");
  expect(fixture.objects.put.mock.calls[0][0].metadata).not.toHaveProperty("height");
  expect(fixture.store.insertMedia).toHaveBeenCalledWith(expect.objectContaining({ width: undefined, height: undefined }));
});

test("valid SVG with XML prolog and comments trims non-rendering wrappers and uploads cleanly", async () => {
  const fixture = createUploadFixture();
  const svg = '<?xml version="1.0" encoding="UTF-8"?>\n<!-- exported from editor -->\n'
    + '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">'
    + '<!-- layer 1 --><rect width="24" height="24" fill="#000"/></svg>';
  const file = new File([svg], "illustration.svg", { type: "image/svg+xml" });

  await fixture.uploader.uploadImage({ file, collection: COLLECTION, uploadedBy: UPLOADED_BY });

  expect(fixture.events).toEqual(["object", "row"]);
  const storedBody = new TextDecoder().decode(fixture.objects.put.mock.calls[0][0].body);
  expect(storedBody).toBe(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><rect width="24" height="24" fill="#000"/></svg>',
  );
  expect(fixture.store.insertMedia).toHaveBeenCalledWith(expect.objectContaining({
    mimeType: "image/svg+xml",
    sizeInBytes: storedBody.length,
  }));
});

test.each([
  {
    name: "script element",
    body: '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
  },
  {
    name: "inline event handler",
    body: '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><rect width="10" height="10"/></svg>',
  },
  {
    name: "foreignObject element",
    body: '<svg xmlns="http://www.w3.org/2000/svg"><foreignObject><div>xss</div></foreignObject></svg>',
  },
  {
    name: "javascript href",
    body: '<svg xmlns="http://www.w3.org/2000/svg"><a href="javascript:alert(1)"><text>x</text></a></svg>',
  },
  {
    name: "external href reference",
    body: '<svg xmlns="http://www.w3.org/2000/svg"><use href="https://evil.example/a.svg#x"/></svg>',
  },
  {
    name: "custom namespaced external href",
    body: '<svg xmlns="http://www.w3.org/2000/svg" xmlns:x="http://www.w3.org/1999/xlink"><use x:href="https://evil.example/a.svg#x"/></svg>',
  },
  {
    name: "CSS hex-escaped url in style",
    body: '<svg xmlns="http://www.w3.org/2000/svg"><rect width="10" height="10" style="background-image:\\75 rl(https://evil.example/a)"/></svg>',
  },
  {
    name: "CDATA smuggling",
    body: '<svg xmlns="http://www.w3.org/2000/svg"><![CDATA[<script>alert(1)</script>]]></svg>',
  },
  {
    name: "unterminated comment",
    body: '<svg xmlns="http://www.w3.org/2000/svg"><!-- <rect width="10" height="10"/></svg>',
  },
])("malicious SVG ($name) is rejected before storage admission", async ({ body }) => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const fixture = createUploadFixture({ configured: false });
  const file = new File([body], "malicious.svg", { type: "image/svg+xml" });

  await expect(fixture.uploader.uploadImage({ file, collection: COLLECTION, uploadedBy: UPLOADED_BY }))
    .rejects.toMatchObject({ code: "INPUT_PARSE_ERROR" });
  expect(fixture.objects.isConfigured).not.toHaveBeenCalled();
  expect(fixture.objects.put).not.toHaveBeenCalled();
  expect(fixture.events).toEqual([]);
});

test("repeated filename dots retain one extension separator without creating extra key segments", async () => {
  const fixture = createUploadFixture();
  const file = new File([PNG_BYTES], "cover...final.svg", { type: "image/svg+xml" });
  const result = await fixture.uploader.uploadImage({ file, collection: COLLECTION, uploadedBy: UPLOADED_BY });

  expect(result.key).toBe(getCmsImageR2Key({ collection: COLLECTION, filename: "upload-id-cover.final.png" }));
  expect(fixture.events).toEqual(["object", "row"]);
  expect(fixture.objects.put).toHaveBeenCalledWith(expect.objectContaining({ key: result.key }));
  expect(fixture.store.insertMedia).toHaveBeenCalledWith(expect.objectContaining({ fileName: file.name, bucketKey: result.key }));
});

test.each([
  { type: "image/svg+xml", body: "not an SVG document".repeat(8), message: "File does not appear to be a valid SVG image" },
  { type: "image/png", body: "unrecognized image bytes".repeat(8), message: "Unable to determine file type. Please upload a valid image file." },
])("invalid $type content is refused before storage admission", async ({ type, body, message }) => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const fixture = createUploadFixture({ configured: false });
  const file = new File([body], "invalid-image", { type });
  await expect(fixture.uploader.uploadImage({ file, collection: COLLECTION, uploadedBy: UPLOADED_BY }))
    .rejects.toMatchObject({ code: "INPUT_PARSE_ERROR", message });
  expect(fixture.objects.isConfigured).not.toHaveBeenCalled();
  expect(fixture.events).toEqual([]);
});

test("oversized files are refused before reading bytes or checking object storage", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const fixture = createUploadFixture({ configured: false });
  const file = new File([new Uint8Array(CMS_IMAGE_MAX_FILE_SIZE + 1)], "large.png", { type: "image/png" });
  const readBytes = vi.spyOn(file, "arrayBuffer");
  await expect(fixture.uploader.uploadImage({ file, collection: COLLECTION, uploadedBy: UPLOADED_BY }))
    .rejects.toMatchObject({ code: "INPUT_PARSE_ERROR" });
  expect(readBytes).not.toHaveBeenCalled();
  expect(fixture.objects.isConfigured).not.toHaveBeenCalled();
  expect(fixture.events).toEqual([]);
});

test("unconfigured storage refuses a valid image before allocating a filename", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const fixture = createUploadFixture({ configured: false });
  const file = new File([PNG_BYTES], "cover.png", { type: "image/png" });
  await expect(fixture.uploader.uploadImage({ file, collection: COLLECTION, uploadedBy: UPLOADED_BY }))
    .rejects.toMatchObject({ code: "INTERNAL_SERVER_ERROR", message: "R2 bucket not configured" });
  expect(fixture.randomId).not.toHaveBeenCalled();
  expect(fixture.events).toEqual([]);
});

test("object failure leaves no media row and maps unknown errors to the existing upload error", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const fixture = createUploadFixture({ objectError: new Error("storage unavailable") });
  const file = new File([PNG_BYTES], "cover.png", { type: "image/png" });
  await expect(fixture.uploader.uploadImage({ file, collection: COLLECTION, uploadedBy: UPLOADED_BY }))
    .rejects.toMatchObject({ code: "INTERNAL_SERVER_ERROR", message: "Failed to upload image" });
  expect(fixture.events).toEqual(["object"]);
  expect(fixture.store.insertMedia).not.toHaveBeenCalled();
});

test("a row refusal preserves the committed object and the original ActionError", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const rowError = new ActionError("CONFLICT", "media row refused");
  const fixture = createUploadFixture({ rowError });
  const file = new File([PNG_BYTES], "cover.png", { type: "image/png" });
  await expect(fixture.uploader.uploadImage({ file, collection: COLLECTION, uploadedBy: UPLOADED_BY })).rejects.toBe(rowError);
  expect(fixture.events).toEqual(["object", "row"]);
  expect(fixture.objects.delete).not.toHaveBeenCalled();
});

function createUploadFixture({ configured = true, objectError, rowError }: {
  configured?: boolean;
  objectError?: Error;
  rowError?: Error;
} = {}) {
  const events: string[] = [];
  const objects = {
    isConfigured: vi.fn(() => configured),
    delete: vi.fn(async () => {}),
    put: vi.fn(async (__input: Parameters<CmsMediaObjects["put"]>[0]) => {
      events.push("object");
      if (objectError) {
        throw objectError;
      }
    }),
  };
  const store = {
    insertMedia: vi.fn(async (input: Parameters<CmsMediaRepo["insertMedia"]>[0]): Promise<CmsMedia> => {
      events.push("row");
      if (rowError) {
        throw rowError;
      }
      return { ...input, id: "cms-upload-media", width: input.width ?? null, height: input.height ?? null,
        alt: null, createdAt: UPLOAD_DATE, updatedAt: UPLOAD_DATE, updateCounter: 0 };
    }),
  };
  const randomId = vi.fn(() => "upload-id");
  const uploader = createCmsImageUploader({ store, objects, randomId, now: () => UPLOAD_DATE });
  return { uploader, store, objects, randomId, events };
}
