/** @aiPurpose Own bounded mirror reads and guarded retention/verification writes. */
import type { OAuthAppSummary, UpsertOAuthAppParams } from "@xsaas/saas-server/modules/oauth/model.ts";

export interface OAuthAppRepo {
  correctLegacyCimdOAuthAppSources(clientIds: string[]): Promise<void>;
  upsertOAuthApp(params: UpsertOAuthAppParams): Promise<void>;
  getOAuthAppByClientId(clientId: string): Promise<OAuthAppSummary | null>;
  getOAuthAppsByClientIds(clientIds: string[]): Promise<Map<string, OAuthAppSummary>>;
  listOAuthApps(input: { page: number; pageSize: number }): Promise<{ apps: OAuthAppSummary[]; totalCount: number }>;
  setOAuthAppVerified(input: { clientId: string; isVerified: boolean }): Promise<OAuthAppSummary | null>;
  deleteOAuthApp(clientId: string): Promise<void>;
  listOAuthAppsDueForRenewal(input: { limit: number; dueBefore: Date }): Promise<OAuthAppSummary[]>;
  listExpiredUnverifiedDcrOAuthApps(input: { limit: number; expiredBefore: Date }): Promise<OAuthAppSummary[]>;
  deleteUnverifiedDcrOAuthApps(clientIds: string[]): Promise<number>;
  listExpiredUnverifiedCimdOAuthApps(input: { limit: number; inactiveBefore: Date }): Promise<OAuthAppSummary[]>;
  deleteExpiredUnverifiedCimdOAuthApps(input: { clientIds: string[]; inactiveBefore: Date }): Promise<number>;
  markOAuthAppsRenewalAttempted(clientIds: string[]): Promise<void>;
}
