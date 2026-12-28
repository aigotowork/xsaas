import type { CmsMediaListItem, CmsMediaPickerItem, CmsRelatedEntry, CmsMedia } from "@xsaas/saas-server/modules/cms/model/index.ts";

import type { z } from "@xsaas/saas-server/contracts/validation.ts";
import type { listCmsMediaSchema, listCmsMediaForPickerSchema, updateCmsMediaSchema, uploadImageSchema } from "@xsaas/saas-server/modules/cms/schemas/media.schema.ts";
import type { CmsMediaTracker } from "../contracts";
export type CmsMediaListInput = z.output<typeof listCmsMediaSchema>;
export type CmsMediaPickerInput = z.output<typeof listCmsMediaForPickerSchema>;
export type CmsMediaUpdateInput = z.output<typeof updateCmsMediaSchema>;
export interface CmsMediaPage { media: Array<CmsMediaListItem & { usageCount: number }>; pagination: { page: number; limit: number; total: number; pages: number }; }
export interface CmsMediaObjects {
  isConfigured(): boolean;
  delete(key: string): Promise<void>;
  put(input: { key: string; body: ArrayBuffer; contentType: string; metadata: Record<string, string> }): Promise<void>;
}
export interface CmsMediaService extends CmsMediaTracker {
  listCmsMedia(input: CmsMediaListInput): Promise<CmsMediaPage>;
  listCmsMediaForPicker(input: CmsMediaPickerInput): Promise<{ media: CmsMediaPickerItem[]; page: number; limit: number }>;
  getCmsMediaDetails(input: { mediaId: string }): Promise<{ media: CmsMedia; relatedEntries: CmsRelatedEntry[] }>;
  updateCmsMedia(input: CmsMediaUpdateInput): Promise<{ success: boolean; media: CmsMedia | undefined }>;
  getCmsMediaByBucketKey(input: { bucketKey: string }): Promise<Pick<CmsMedia, "id" | "fileName" | "bucketKey" | "alt" | "width" | "height">[]>;
  deleteCmsMedia(input: { mediaId: string }): Promise<{ success: boolean }>;
}
export interface CmsImageUploader { uploadImage(input: z.output<typeof uploadImageSchema> & { uploadedBy: string }): Promise<{ success: boolean; url: string; key: string; mediaId: string }>; }

export interface CmsImageObject {
  body: ReadableStream<Uint8Array>;
  contentType: string | undefined;
  httpEtag: string;
  uploaded: Date;
}
export type CmsImageReadResult =
  | { kind: "image"; object: CmsImageObject; contentType: string; key: string }
  | { kind: "refused"; status: 400 | 403 | 404 | 500; error: string };
export interface CmsImageReader {
  readImage(input: { path: string[] }): Promise<CmsImageReadResult>;
}
