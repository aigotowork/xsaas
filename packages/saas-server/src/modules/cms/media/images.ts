import "server-only";
import { CMS_IMAGES_BASE_PATH } from "@xsaas/app/config/constants.ts";
import type { CmsImageObject, CmsImageReader } from "./contracts";
export function createCmsImageReader({ configured, readObject }: {
  configured(): boolean;
  readObject(key: string): Promise<CmsImageObject | null>;
}): CmsImageReader {
  return {
    async readImage({ path }) {
      if (!configured()) {
        return { kind: "refused", status: 500, error: "R2 bucket not configured" };
      }
      const key = path.join("/");
      if (!key) {
        return { kind: "refused", status: 400, error: "Invalid image path" };
      }
      if (!key.startsWith(`${CMS_IMAGES_BASE_PATH}/`)) {
        console.warn(`Attempted to access non-CMS image: ${key}`);
        return { kind: "refused", status: 403, error: "Access denied: Not a CMS image" };
      }
      if (key.includes("..") || key.includes("//")) {
        console.warn(`Path traversal attempt detected: ${key}`);
        return { kind: "refused", status: 400, error: "Invalid path" };
      }
      if (key.split("/").length < 3) {
        return { kind: "refused", status: 400, error: "Invalid CMS image path structure" };
      }
      const object = await readObject(key);
      if (!object) {
        return { kind: "refused", status: 404, error: "Image not found" };
      }
      const contentType = object.contentType || "application/octet-stream";
      const normalizedContentType = contentType.split(";", 1)[0]?.trim().toLowerCase() ?? "";
      if (!normalizedContentType.startsWith("image/")) {
        console.warn(`Non-image content type detected: ${contentType} for key: ${key}`);
        return { kind: "refused", status: 400, error: "Invalid content type" };
      }
      return { kind: "image", object, contentType, key };
    },
  };
}
