import { uploadImageAction } from "@xsaas/app/generated/browser/cms.ts";
import { CMS_IMAGE_MAX_FILE_SIZE } from "@xsaas/app/config/constants.ts";

/** @aiusage Upload through the CMS action with collection, progress and cancellation; call only from the CMS boundary. */
export const handleImageUpload = async (
  file: File,
  collection: string,
  onProgress?: (event: { progress: number }) => void,
  abortSignal?: AbortSignal
): Promise<string> => {
  if (!file) {
    throw new Error("No file provided")
  }

  if (file.size > CMS_IMAGE_MAX_FILE_SIZE) {
    throw new Error(
      `File size exceeds maximum allowed (${CMS_IMAGE_MAX_FILE_SIZE / (1024 * 1024)}MB)`
    )
  }

  if (abortSignal?.aborted) {
    throw new Error("Upload cancelled")
  }

  try {
    // Simulate progress at start
    onProgress?.({ progress: 10 })

    // Execute the upload action
    const { data: result, serverError } = await uploadImageAction({ file, collection })

    if (abortSignal?.aborted) {
      throw new Error("Upload cancelled")
    }

    if (serverError) {
      throw new Error(serverError.message)
    }

    if (!result?.url) {
      throw new Error("No URL returned from upload")
    }

    // Report completion
    onProgress?.({ progress: 100 })

    return result.url
  } catch (error) {
    if (abortSignal?.aborted) {
      throw new Error("Upload cancelled", { cause: error })
    }
    throw error
  }
}
