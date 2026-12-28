import "server-only";
import { CMS_IMAGES_BASE_PATH } from "@xsaas/app/config/constants.ts";

export function getCmsImageR2Key({
  collection,
  filename,
}: {
  collection: string;
  filename: string;
}): string {
  return `${CMS_IMAGES_BASE_PATH}/${collection}/${filename}`;
}
