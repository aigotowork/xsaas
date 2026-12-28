import type { RetentionRepo } from "@xsaas/saas-server/modules/maintenance/repository/index.ts";

export interface RetentionDependencies {
  repo: RetentionRepo;
  deleteDeadApiKeys(input: { ids: readonly string[]; now: Date }): Promise<number>;
  pruneCmsEntryVersions(entryId: string): Promise<void>;
  purgeObjectCaches(keys: string[]): Promise<unknown>;
  cmsEnabled: boolean;
  orphanObjects?: { bucket: R2Bucket; kv: KVNamespace };
}
