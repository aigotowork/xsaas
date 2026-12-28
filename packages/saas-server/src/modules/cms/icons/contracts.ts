import type { CmsIconBody } from "@xsaas/saas-server/modules/cms/model/index.ts";
import type { CmsIconSearchGroup } from "./cms-icon-rules";
export interface CmsIconService {
  fetchIconBodies(input: { keys: string[] }): Promise<Map<string, CmsIconBody>>;
  requireIconBodies(input: { keys: string[] }): Promise<Map<string, CmsIconBody>>;
  searchIcons(input: { query: string }): Promise<CmsIconSearchGroup[]>;
}
export interface CmsIconDependencies {
  fetchIconify(input: { path: string; init: RequestInit }): Promise<Response>;
  cache: {
    read(input: { key: string }): Promise<CmsIconSearchGroup[] | null>;
    write(input: { key: string; groups: CmsIconSearchGroup[]; ttlSeconds: number }): Promise<void>;
  };
}
