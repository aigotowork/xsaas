import { CMS_IMAGES_API_ROUTE } from "@xsaas/app/config/constants.ts";

export function getCmsImagePublicUrl(r2Key: string): string {
  return `${CMS_IMAGES_API_ROUTE}/${r2Key}`;
}

export interface CmsMedia {
  id: string;
  fileName: string;
  mimeType: string;
  sizeInBytes: number;
  bucketKey: string;
  width: number | null;
  height: number | null;
  alt: string | null;
  uploadedBy: string;
  createdAt: Date;
  updatedAt: Date;
  updateCounter: number | null;
}

export type CmsMediaPickerItem = Pick<
  CmsMedia,
  "id" | "fileName" | "mimeType" | "sizeInBytes" | "bucketKey" | "width" | "height" | "alt" | "createdAt"
>;

export type CmsRelatedEntry = Pick<
  import("./entry").CmsEntry,
  "id" | "title" | "slug" | "collection" | "status" | "createdAt"
>;

export type CmsMediaContentEntry = Pick<
  import("./entry").CmsEntry,
  "id" | "slug" | "collection" | "title" | "seoDescription" | "content"
>;

export type CmsMediaListItem = Omit<CmsMedia, "updateCounter">;

export type CmsMediaPickerReference = Pick<CmsMedia, "id" | "fileName" | "bucketKey" | "alt" | "width" | "height">;
