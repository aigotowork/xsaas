// Import-free so clients and request schemas share the same report vocabulary.
export const CMS_EFFECTS = [
  "tags", "media", "search", "version", "schedule", "cache", "kvTags", "html", "workersCache", "warm", "delayedRepurge",
] as const;

export const CMS_EFFECT_STATUSES = ["ok", "failed", "skipped_dependency", "scheduled", "unconfigured"] as const;

export type CmsEffect = typeof CMS_EFFECTS[number];
export type CmsEffectStatus = typeof CMS_EFFECT_STATUSES[number];

export interface CmsMutationReport {
  commit: "committed";
  effects: Partial<Record<CmsEffect, CmsEffectStatus>>;
}
