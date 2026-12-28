/** @aiPurpose Own bounded administration read inputs and native screen projections without runtime dependencies. */
import { cmsNavigationKeys } from "@xsaas/app/config/cms-collections.ts";
import { LOCALES } from "@xsaas/app/config/i18n/config.ts";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import type { ConfigDiagnostics } from "@xsaas/app/config/contracts.ts";
import type { FeatureOverrideChange, RuntimeFeatures } from "@xsaas/app/config/features/contracts.ts";
import { z } from "@xsaas/saas-server/contracts/validation.ts";
import { revokeUserConnectedAppSchema } from "@xsaas/saas-server/modules/identity/schemas/admin-users.schema.ts";
import { removeTeamMemberSchema } from "@xsaas/saas-server/modules/identity/schemas/admin-teams.schema.ts";
import { cmsTagIdSchema } from "@xsaas/saas-server/modules/cms/schemas/tag.schema.ts";
import { adminSeoQuerySchema } from "@xsaas/saas-server/modules/seo/schemas/admin-seo-query.schema.ts";
import { candidateRefSchema } from "@xsaas/saas-server/modules/seo/schemas/seo.schema.ts";
import type { UserBanEvent, UserBanImpact } from "@xsaas/saas-server/modules/account/administration/contracts.ts";
import type { ApiKeyFeatureAvailability, ApiKeySummary } from "@xsaas/saas-server/modules/api-keys/contracts.ts";
import type { ConnectedApp } from "@xsaas/saas-server/modules/oauth/contracts.ts";
import type { AdminTeamReader } from "@xsaas/saas-server/modules/administration/teams/contracts.ts";
import type { AnalyticsDeliveryStatus } from "@xsaas/saas-server/modules/analytics/server/contracts.ts";
import type { ExternalResource } from "@xsaas/saas-server/modules/external-resources/contracts.ts";
import type { DatabaseScenario, DatabaseTableDescription } from "@xsaas/saas-server/modules/administration/database-inspector/contracts.ts";
import type { DatabaseQueryGraph, DatabaseSchemaGraph } from "@xsaas/saas-server/modules/administration/database-inspector/explorer-contracts.ts";
import type { QueueMetricsTableState, QueuePreviewTableState, ScheduledJobTableRow } from "@xsaas/saas-server/modules/scheduler/contracts.ts";
import type { CmsCollectionListItem, CmsTag, CmsTaggedEntry, CmsTagLocaleSibling } from "@xsaas/saas-server/modules/cms/model/index.ts";
import type { CmsNavigationReader } from "@xsaas/saas-server/modules/cms/navigation/contracts.ts";
import type { AdminInventoryResult, AdminInventoryRow, AdminPathChildrenResult, CandidateRef, DirectorySnapshot, SourceReadState } from "@xsaas/saas-server/modules/seo/pages/contracts.ts";
import type { FeedbackContactPage } from "@xsaas/saas-server/modules/feedback/contracts.ts";
import type { FeedbackDetail } from "@xsaas/saas-server/modules/feedback/model/index.ts";
import type { AdminScope } from "@xsaas/saas-server/runtime/operation/admin-scopes.ts";

export const adminConsoleUserSchema = revokeUserConnectedAppSchema.pick({ userId: true });
export const adminConsoleTeamSchema = removeTeamMemberSchema.pick({ teamId: true });
export const adminConsoleTagSchema = cmsTagIdSchema;
export const adminConsoleNavigationSchema = z.object({ navigationKey: z.enum(cmsNavigationKeys) });
export const adminConsoleLocaleSchema = z.object({ locale: z.enum(LOCALES) });
export const adminConsoleConfigSchema = z.object({ includeOverrides: z.boolean().prefault(false) });
export const adminConsoleResourcesSchema = z.object({ resolveStripeIdentity: z.boolean().prefault(false) });
export const adminConsoleSeoDirectorySchema = z.object({ query: adminSeoQuerySchema });
export const adminConsoleSeoPageSchema = z.object({ candidate: candidateRefSchema });

export interface AdminUserBanState {
  impact: UserBanImpact;
  events: UserBanEvent[];
}

export interface AdminTeamSections {
  members: Awaited<ReturnType<AdminTeamReader["listTeamMembers"]>>;
  invitations: Awaited<ReturnType<AdminTeamReader["listTeamInvitations"]>>;
  apiKeys: Awaited<ReturnType<AdminTeamReader["listTeamApiKeys"]>>;
}

export interface AdminApiAccessView {
  keys: ApiKeySummary[];
  grants: ConnectedApp[];
  featureState: ApiKeyFeatureAvailability;
  scopeNames: readonly AdminScope[];
  endpoints: { rest: string; mcp: string; openapi: string; docs: string };
}

export interface AdminAnalyticsStatusView {
  status: AnalyticsDeliveryStatus;
  resources: readonly ExternalResource[];
}

export interface AdminConfigView {
  diagnostics: ConfigDiagnostics;
  resources: readonly ExternalResource[];
  features: RuntimeFeatures | null;
  history: FeatureOverrideChange[];
}

export interface AdminDatabaseWorkspaceView {
  dictionary: DatabaseTableDescription[];
  scenarios: DatabaseScenario[];
  schemaGraph: DatabaseSchemaGraph;
  scenarioGraphs: Record<string, DatabaseQueryGraph>;
}

export interface AdminSchedulerStatusView {
  d1Jobs: ScheduledJobTableRow[];
  queueMetrics: QueueMetricsTableState;
  queuePreview: QueuePreviewTableState;
}

export interface AdminCmsTagDetailView {
  tag: CmsTag;
  localeSiblings: CmsTagLocaleSibling[];
  entriesByCollection: Record<string, CmsTaggedEntry[]>;
}

export interface AdminCmsNavigationView {
  initialTree: Awaited<ReturnType<CmsNavigationReader["getFreshCmsNavigationTree"]>>;
  entries: CmsCollectionListItem[];
  entryLocalesByEntryId: Record<string, Locale[]>;
}

export interface AdminSeoDirectoryView {
  inventory: AdminInventoryResult | null;
  tree: AdminPathChildrenResult | null;
  sources: string[];
  collections: string[];
  unavailableFilter: boolean;
}

export interface AdminSeoPageView {
  row: AdminInventoryRow | null;
  source: SourceReadState | undefined;
  readAt: string;
  publicHref: string | undefined;
}

export interface AdminSeoSitemapView {
  basis: string;
  completeness: DirectorySnapshot["completeness"];
  count: number;
  sitemapUrl: string;
  entries: { candidate: CandidateRef; canonical: string | undefined; lastModified: string | undefined }[];
}

export interface AdminFeedbackDetailView {
  feedback: FeedbackDetail;
  contacts: FeedbackContactPage;
}
