/** @aiPurpose Validate image bytes and store the object before committing its CMS media record. */
import "server-only";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { fileTypeFromBuffer } from "file-type";
import imageSize from "image-size";
import { CMS_IMAGE_MAX_FILE_SIZE, CMS_ALLOWED_IMAGE_TYPES } from "@xsaas/app/config/constants.ts";
import { getCmsImageR2Key } from "./cms-images";
import { getCmsImagePublicUrl } from "@xsaas/saas-server/modules/cms/model/index.ts";
import { findSvgMarkupRejection, prepareUploadedSvgMarkup } from "@xsaas/saas-server/modules/cms/icons/svg-markup.ts";
import type { CmsImageUploader, CmsMediaObjects } from "./contracts";
import type { CmsMediaRepo } from "@xsaas/saas-server/modules/cms/repository/index.ts";
const CMS_SVG_MAX_FILE_SIZE = 512 * 1024;
const SVG_HEADER_SNIFF_BYTES = 4096;

/** @aiPurpose Create the CMS image upload capability. @aiUsage Inject object storage and media persistence; upload refusals preserve their ActionError codes. */
export function createCmsImageUploader({ store, objects, randomId, now }: { store: Pick<CmsMediaRepo, "insertMedia">; objects: CmsMediaObjects; randomId(): string; now(): Date }): CmsImageUploader {
  function sanitizeFilename(filename: string): string {
    // Remove any path separators and keep only alphanumeric, dash, underscore, and dot
    return filename
      .replace(/[^a-zA-Z0-9._-]/g, "_")
      .replace(/\.+/g, ".")
      .replace(/^\.+|\.+$/g, "")
      .slice(0, 100); // Limit length
  }

  function generateUniqueFilename({
    originalFilename,
    extension,
  }: {
    originalFilename: string;
    extension: string;
  }): string {
    const uniqueId = randomId();
    const sanitizedName = sanitizeFilename(originalFilename);
    const nameWithoutExt = sanitizedName.replace(/\.[^/.]+$/, "");

    return `${uniqueId}-${nameWithoutExt}.${extension}`;
  }

  async function uploadImage(input: Parameters<CmsImageUploader["uploadImage"]>[0]) {
    try {
      const { file, collection, uploadedBy } = input;

      if (file.size > CMS_IMAGE_MAX_FILE_SIZE) {
        throw new ActionError(
          "INPUT_PARSE_ERROR",
          `File size exceeds maximum allowed size of ${CMS_IMAGE_MAX_FILE_SIZE / 1024 / 1024}MB`
        );
      }

      // Convert File to ArrayBuffer for validation and upload
      const arrayBuffer = await file.arrayBuffer();

      const { mime: actualMimeType, ext: fileExtension } = await detectImageType({ arrayBuffer, declaredType: file.type });

      const uploadBody = actualMimeType === "image/svg+xml"
        ? sanitizeUploadedSvg(arrayBuffer)
        : arrayBuffer;

      if (!objects.isConfigured()) {
        throw new ActionError("INTERNAL_SERVER_ERROR", "R2 bucket not configured");
      }

      const uniqueFilename = generateUniqueFilename({
        originalFilename: file.name,
        extension: fileExtension,
      });

      const r2Key = getCmsImageR2Key({
        collection,
        filename: uniqueFilename,
      });

      const { width, height } = readImageDimensions({ arrayBuffer: uploadBody, mimeType: actualMimeType });

      // Upload to R2
      await objects.put({ key: r2Key, body: uploadBody, contentType: actualMimeType, metadata: {
          originalFilename: file.name,
          uploadedBy: uploadedBy,
          uploadedAt: now().toISOString(),
          detectedMimeType: actualMimeType,
          collection,
          ...(width && { width: width.toString() }),
          ...(height && { height: height.toString() }),
        },
      });

      // Save media record to database
      const mediaRecord = await store.insertMedia({
        fileName: file.name,
        mimeType: actualMimeType,
        sizeInBytes: uploadBody.byteLength,
        bucketKey: r2Key,
        uploadedBy: uploadedBy,
        width,
        height,
      });

      const publicUrl = getCmsImagePublicUrl(r2Key);

      return {
        success: true,
        url: publicUrl,
        key: r2Key,
        mediaId: mediaRecord.id,
      };
    } catch (error) {
      console.error("Image upload error:", error);
      if (error instanceof ActionError) {
        throw error;
      }
      throw new ActionError("INTERNAL_SERVER_ERROR", "Failed to upload image");
    }
  }
  return { uploadImage };
}

async function detectImageType({ arrayBuffer, declaredType }: {
  arrayBuffer: ArrayBuffer;
  declaredType: string;
}): Promise<{ mime: string; ext: string }> {
  const detectedType = await fileTypeFromBuffer(arrayBuffer);
  let imageType: { mime: string; ext: string };
  // file-type does not detect SVG via magic bytes, and detects XML-prolog SVGs as application/xml.
  if ((!detectedType || detectedType.mime === "application/xml") && declaredType === "image/svg+xml") {
    const start = new TextDecoder().decode(arrayBuffer.slice(0, SVG_HEADER_SNIFF_BYTES)).replace(/^\uFEFF/, "");
    if (/<svg[\s>/]/i.test(start) || start.trimStart().startsWith("<?xml")) {
      imageType = { mime: "image/svg+xml", ext: "svg" };
    } else {
      throw new ActionError("INPUT_PARSE_ERROR", "File does not appear to be a valid SVG image");
    }
  } else if (!detectedType) {
    throw new ActionError("INPUT_PARSE_ERROR", "Unable to determine file type. Please upload a valid image file.");
  } else {
    imageType = detectedType;
  }
  if (!(CMS_ALLOWED_IMAGE_TYPES as readonly string[]).includes(imageType.mime)) {
    throw new ActionError(
      "INPUT_PARSE_ERROR",
      `Invalid file type: ${imageType.mime}. Allowed types: ${CMS_ALLOWED_IMAGE_TYPES.join(", ")}`
    );
  }
  return imageType;
}

function sanitizeUploadedSvg(arrayBuffer: ArrayBuffer): ArrayBuffer {
  if (arrayBuffer.byteLength > CMS_SVG_MAX_FILE_SIZE) {
    throw new ActionError(
      "INPUT_PARSE_ERROR",
      `SVG file size exceeds maximum allowed size of ${CMS_SVG_MAX_FILE_SIZE / 1024}KB`,
    );
  }
  const svg = new TextDecoder().decode(arrayBuffer).replace(/^\uFEFF/, "");
  const openingIndex = svg.search(/<svg[\s>/]/i);
  if (openingIndex < 0) {
    throw new ActionError("INPUT_PARSE_ERROR", "File does not appear to be a valid SVG image");
  }

  const closingIndex = svg.toLowerCase().lastIndexOf("</svg");
  const closingEndIndex = closingIndex >= 0 ? svg.indexOf(">", closingIndex) : -1;
  let sanitized: string;

  if (closingIndex > openingIndex && closingEndIndex >= 0) {
    sanitized = prepareUploadedSvgMarkup({ svg, closingIndex });
  } else {
    // Valid self-closing <svg .../> has no </svg> tag; slice just the root tag and let the XML parser validate it.
    const selfClosingEnd = svg.indexOf("/>", openingIndex);
    if (selfClosingEnd < 0) {
      throw new ActionError("INPUT_PARSE_ERROR", "File does not appear to be a valid SVG image");
    }
    sanitized = svg.slice(openingIndex, selfClosingEnd + 2);
  }

  const rejection = findSvgMarkupRejection(sanitized);
  if (rejection) {
    throw new ActionError("INPUT_PARSE_ERROR", `Unsafe SVG image: ${rejection.diagnostic}`);
  }

  const encoded = new TextEncoder().encode(sanitized);
  return encoded.buffer.slice(encoded.byteOffset, encoded.byteOffset + encoded.byteLength);
}

function readImageDimensions({ arrayBuffer, mimeType }: {
  arrayBuffer: ArrayBuffer;
  mimeType: string;
}): { width: number | undefined; height: number | undefined } {
  let width: number | undefined;
  let height: number | undefined;
  if (mimeType !== "image/svg+xml") {
    try {
      const dimensions = imageSize(Buffer.from(arrayBuffer));
      width = dimensions.width;
      height = dimensions.height;
    } catch (error) {
      // A missing dimension does not refuse an otherwise valid upload.
      console.warn("Failed to extract image dimensions:", error);
    }
  }
  return { width, height };
}
