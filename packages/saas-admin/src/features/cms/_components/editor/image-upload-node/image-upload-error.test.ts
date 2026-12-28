import { describe, expect, test } from "vitest";
import { createImageUploadError, getImageUploadErrorCode } from "./image-upload-error";

describe("image upload error classification", () => {
  test.each(["file-size", "file-type", "upload"] as const)("keeps %s independent of translated error text", (code) => {
    const error = createImageUploadError(code);
    error.message = "任意の翻訳 / arbitrary revised translation";
    expect(getImageUploadErrorCode(error)).toBe(code);
  });

  test.each([new Error("file-size"), new Error("File is too large"), null, "file-type", { code: "file-size" }])(
    "does not mistake provider errors for local validation: %s",
    (error) => {
      expect(getImageUploadErrorCode(error)).toBe("upload");
    },
  );

  test("falls back for an unknown code rather than treating it as validation", () => {
    expect(getImageUploadErrorCode(Object.assign(new Error("failure"), { name: "ImageUploadError", code: "unknown" }))).toBe("upload");
  });
});
