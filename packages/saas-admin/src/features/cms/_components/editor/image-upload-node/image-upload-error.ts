/** @aiPurpose Preserve typed CMS upload refusals without interpreting provider error text. */
/** @aiPurpose Create a controlled upload refusal. @aiUsage Pass only a supported size or type code from the CMS upload boundary. */
export function createImageUploadError(code: ImageUploadErrorCode) {
  return Object.assign(new Error(code), { name: "ImageUploadError", code });
}

// Ordinary provider errors must use the generic message even if their text matches a translation.
/** @aiPurpose Select safe upload feedback. @aiUsage Map unknown provider errors to the generic upload message. */
export function getImageUploadErrorCode(error: unknown): ImageUploadErrorCode {
  if (error instanceof Error && error.name === "ImageUploadError" && "code" in error
    && (error.code === "file-size" || error.code === "file-type")) {
    return error.code;
  }
  return "upload";
}

type ImageUploadErrorCode = "file-size" | "file-type" | "upload";
