/** @aiPurpose System maintenance outcomes shared by browser and machine callers. */
import type { CollectionsUnion } from "@xsaas/app/config/cms-collections.ts";
import type { EdgeHtmlZonePurgeOutcome } from "@xsaas/saas-server/runtime/policy/cache/edge-html-cache.ts";
import type { SystemAction } from "@xsaas/saas-server/contracts/schemas/system-action.schema.ts";

export interface AdminSystemActionResult {
  /** Untranslated prose for REST and MCP callers. */
  message: string;
  /** The panel translates these facts without parsing or changing the machine message. */
  presentation: AdminSystemActionPresentation;
  /** Part of the work failed and `message` names it, so the panel warns instead of reporting success. */
  partial?: boolean;
}

/** The two purges that count their work — one KV, one Cache API; the count is required for both. */
export interface AdminPurgeCountResult extends AdminSystemActionResult {
  deletedKeyCount: number;
}

export interface AdminEdgeHtmlPurgeResult extends AdminPurgeCountResult {
  zonePurge: EdgeHtmlZonePurgeOutcome;
}

export type CmsPurgeFailureNote = "cmsZoneFailed" | "cmsWorkersFailed";

export type CmsSystemActionPresentation =
  | { key: "searchRebuiltAll" | "searchClearedAll" | "cmsCleared"; params?: never }
  | {
      key: "searchRebuiltCollection" | "searchClearedCollection";
      params: { collection: CollectionsUnion };
    };

export type AdminSystemActionPresentation =
  | (CmsSystemActionPresentation & { notes: CmsPurgeFailureNote[] })
  | { key: "kvPurged"; params: { count: number } }
  | { key: "edgePurged"; params: { count: number }; zonePurge: EdgeHtmlZonePurgeOutcome }
  | { key: "workersPurged" | "cloudflarePurged"; params?: never }
  | { key: "cloudflarePurgedWithId"; params: { purgeId: string } };
/** @aiPurpose Offer configured maintenance commands with original partial-failure outcomes. @aiUsage Call only after the browser or bearer administrator guard; no App Router scope is required. */
export interface AdminSystemActions {
  purgeKvPageCaches(): Promise<AdminPurgeCountResult>;
  purgeEdgeHtmlCache(): Promise<AdminEdgeHtmlPurgeResult>;
  purgeWorkersCdnCache(): Promise<AdminSystemActionResult>;
  purgeCloudflareCdnCache(): Promise<AdminSystemActionResult>;
  rebuildSearchIndexes(collection: CollectionsUnion | undefined): Promise<AdminSystemActionResult>;
  clearSearchCache(collection: CollectionsUnion | undefined): Promise<AdminSystemActionResult>;
  clearCmsCache(): Promise<AdminSystemActionResult>;
  getAvailability(): Promise<AdminSystemActionAvailability>;
  run(input: SystemAction): Promise<AdminSystemActionResult>;
}

export interface AdminSystemActionAvailability {
  purgeCloudflareCdnCache: boolean;
}
