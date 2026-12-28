/** @aiPurpose Bind administration screen reads to injected native capabilities after per-operation admission. */
import "server-only";
import { implement } from "@orpc/server";
import { operationMiddleware, type OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";
import { adminConsoleReadsContract } from "@xsaas/saas-server/contracts/browser/admin-console-reads.ts";
import { CMS_STATUS_FILTER_ALL } from "@xsaas/saas-server/modules/cms/model/index.ts";
import { evaluateSeoRules } from "@xsaas/saas-server/modules/seo/checks/index.ts";
import { SEO_CHECK_ADMIN_LIMITS } from "@xsaas/saas-server/modules/seo/checks/contracts.ts";
import type { AccountBanAdministration, AdminApiKeyAdministration, UserAdministration, UserCredentialAdministration } from "@xsaas/saas-server/modules/account/administration/contracts.ts";
import type { NativeIdentityAdministration } from "@xsaas/saas-server/modules/account/administration/native-identity/contracts.ts";
import type { AdminTeamReader } from "@xsaas/saas-server/modules/administration/teams/contracts.ts";
import type { AdminOAuthGrants } from "@xsaas/saas-server/modules/administration/admin-oauth-grants/contracts.ts";
import type { AnalyticsStatus } from "@xsaas/saas-server/modules/analytics/server/contracts.ts";
import type { CmsEntryReader } from "@xsaas/saas-server/modules/cms/entry/contracts.ts";
import type { CmsTagReader } from "@xsaas/saas-server/modules/cms/tags/contracts.ts";
import type { CmsNavigationAdminReader } from "@xsaas/saas-server/modules/cms/navigation/contracts.ts";
import type { FeedbackAdministration } from "@xsaas/saas-server/modules/feedback/contracts.ts";
import type { SchedulerDiagnostics } from "@xsaas/saas-server/modules/scheduler/contracts.ts";
import type { AdminSystemActions } from "@xsaas/saas-server/modules/administration/system-actions/contracts.ts";
import type { DatabaseInspector, DatabaseTableDescription } from "@xsaas/saas-server/modules/administration/database-inspector/contracts.ts";
import type { DatabaseSchemaGraph } from "@xsaas/saas-server/modules/administration/database-inspector/explorer-contracts.ts";
import type { AdminInventoryResult, CandidateRef, SeoPageService } from "@xsaas/saas-server/modules/seo/pages/contracts.ts";
import type { SeoCheckService } from "@xsaas/saas-server/modules/seo/checks/contracts.ts";
import type { AdminSeoQuery } from "@xsaas/saas-server/modules/seo/schemas/admin-seo-query.schema.ts";
import type { ConfigDiagnostics } from "@xsaas/app/config/contracts.ts";
import type { FeatureOverrideChange, RuntimeFeatures } from "@xsaas/app/config/features/contracts.ts";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import type { CmsNavigationKey, CollectionsUnion } from "@xsaas/app/config/cms-collections.ts";
import type { ExternalResource } from "@xsaas/saas-server/modules/external-resources/contracts.ts";
import type { AdminApiAccessView, AdminSeoDirectoryView, AdminSeoPageView } from "../schemas/console-read-views";

const implementation = implement(adminConsoleReadsContract).$context<AdminConsoleReadContext>().use(operationMiddleware);

/** @aiPurpose Bind every missing screen read to its native capability and existing failure boundary. @aiUsage Inject the request-local console provider after cookie/live-admin and capability admission; transport preserves native serialization. */
export const adminConsoleReadsRouter = implementation.router({
  getAdminUserDetail: implementation.getAdminUserDetail.handler(({ input, context }) => context.consoleReads.users.getAdminUserDetail(input)),
  getAdminUserAuthenticationMethods: implementation.getAdminUserAuthenticationMethods.handler(async ({ input, context }) => {
    const user = await context.consoleReads.users.getAdminUserDetail(input);
    return context.consoleReads.nativeIdentity.getAuthenticationMethods({ userId: user.id, passkeyCount: user.passkeys.length });
  }),
  getAdminUserIdentityDiagnostics: implementation.getAdminUserIdentityDiagnostics.handler(async ({ input, context }) => {
    const user = await context.consoleReads.users.getAdminUserDetail(input);
    return context.consoleReads.nativeIdentity.getDiagnostics({ userId: user.id, email: user.email });
  }),
  getAdminUserBanState: implementation.getAdminUserBanState.handler(async ({ input, context }) => {
    const [impact, events] = await Promise.all([context.consoleReads.bans.getUserBanImpact(input), context.consoleReads.bans.listUserBanEvents(input)]);
    return { impact, events };
  }),
  getAdminUserCredentials: implementation.getAdminUserCredentials.handler(({ input, context }) => context.consoleReads.credentials.getUserCredentials(input)),
  getAdminTeamHeader: implementation.getAdminTeamHeader.handler(({ input, context }) => context.consoleReads.teams.getAdminTeamHeader(input)),
  getAdminTeamSections: implementation.getAdminTeamSections.handler(async ({ input, context }) => {
    const [members, invitations, apiKeys] = await Promise.all([
      context.consoleReads.teams.listTeamMembers(input), context.consoleReads.teams.listTeamInvitations(input), context.consoleReads.teams.listTeamApiKeys(input),
    ]);
    return { members, invitations, apiKeys };
  }),
  getAdminApiAccess: implementation.getAdminApiAccess.handler(async ({ context }) => {
    const [keys, grants, featureState] = await Promise.all([
      context.consoleReads.apiKeys.listAdminApiKeys(), context.consoleReads.oauthGrants.listAdminOAuthGrants(), context.consoleReads.apiKeys.getAdminApiKeyFeatureState(),
    ]);
    return { keys, grants, featureState, ...context.consoleReads.apiPresentation };
  }),
  getAdminCustomerApiKeys: implementation.getAdminCustomerApiKeys.handler(({ input, context }) => context.consoleReads.apiKeys.getAdminCustomerApiKeys(input)),
  getAdminAnalyticsStatus: implementation.getAdminAnalyticsStatus.handler(async ({ context }) => {
    const status = await context.consoleReads.analytics.get();
    const resources = context.consoleReads.resources.get().filter((resource) => resource.kind === "analytics");
    return { status, resources };
  }),
  getAdminConfig: implementation.getAdminConfig.handler(async ({ input, context }) => {
    const diagnostics = context.consoleReads.config.diagnostics();
    const resources = context.consoleReads.resources.get();
    let features: RuntimeFeatures | null = null;
    let history: FeatureOverrideChange[] = [];
    if (input.includeOverrides) {
      try {
        [features, history] = await Promise.all([context.consoleReads.config.features(), context.consoleReads.config.history()]);
      } catch {
        // Override availability must not hide static, already-redacted deployment diagnostics.
        features = null;
      }
    }
    return { diagnostics, resources, features, history };
  }),
  getAdminResources: implementation.getAdminResources.handler(({ input, context }) => input.resolveStripeIdentity
    ? context.consoleReads.resources.withStripeIdentity()
    : context.consoleReads.resources.get()),
  getAdminDatabaseWorkspace: implementation.getAdminDatabaseWorkspace.handler(async ({ input, context }) => {
    const [dictionary, scenarios, schemaGraph] = await Promise.all([
      context.consoleReads.database.dictionary(input), context.consoleReads.database.inspector.list(input), context.consoleReads.database.schemaGraph(input),
    ]);
    const scenarioGraphs = Object.fromEntries(scenarios.map((scenario) => [scenario.id, context.consoleReads.database.inspector.describe({ id: scenario.id })]));
    return { dictionary, scenarios, schemaGraph, scenarioGraphs };
  }),
  getAdminSchedulerStatus: implementation.getAdminSchedulerStatus.handler(async ({ context }) => {
    const [jobs, metrics, preview] = await Promise.all([
      context.consoleReads.scheduler.listScheduledJobsForAdmin(), context.consoleReads.scheduler.getSchedulerQueueMetricsForAdmin(), context.consoleReads.scheduler.previewSchedulerQueueForAdmin(),
    ]);
    const d1Jobs = jobs.map((job) => ({ id: job.id, type: job.type, dedupeKey: job.dedupeKey, payload: job.payload, runAt: job.runAt.toISOString() }));
    const queueMetrics = metrics.status === "ready"
      ? { ...metrics, oldestMessageTimestamp: metrics.oldestMessageTimestamp?.toISOString() ?? null }
      : metrics;
    const queuePreview = preview.status === "ready"
      ? { ...preview, messages: preview.messages.map((message) => ({
        id: message.id, attempts: message.attempts, bodyText: message.bodyText, metadata: message.metadata, publishedAt: message.publishedAt.toISOString(),
      })) }
      : preview;
    return { d1Jobs, queueMetrics, queuePreview };
  }),
  getAdminSystemAvailability: implementation.getAdminSystemAvailability.handler(({ context }) => context.consoleReads.system.getAvailability()),
  getAdminCmsTagLocaleCoverage: implementation.getAdminCmsTagLocaleCoverage.handler(({ context }) => context.consoleReads.cms.enabledLocales.length > 1
    ? context.consoleReads.cms.tags.getCmsTagLocaleCoverage()
    : new Map<string, Set<Locale>>()),
  getAdminCmsTagDetail: implementation.getAdminCmsTagDetail.handler(async ({ input, context }) => {
    const tag = await context.consoleReads.cms.tags.getCmsTagById(input.id);
    if (!tag) {
      return null;
    }
    const [localeSiblings, entriesByCollection] = await Promise.all([
      context.consoleReads.cms.tags.getCmsTagLocaleSiblings(tag.slug), context.consoleReads.cms.tags.getCmsEntriesByTagId({ tagId: tag.id, status: CMS_STATUS_FILTER_ALL }),
    ]);
    return { tag, localeSiblings, entriesByCollection };
  }),
  getAdminCmsNavigation: implementation.getAdminCmsNavigation.handler(async ({ input, context }) => {
    const collectionSlug = context.consoleReads.cms.collectionForNavigation(input);
    const { tree: initialTree, entries } = await context.consoleReads.cms.navigation.getFreshCmsNavigationWithEntries({ navigationKey: input.navigationKey, status: CMS_STATUS_FILTER_ALL });
    const coverage = await context.consoleReads.cms.entries.getEntryLocalesForSlugs({ collectionSlug, slugs: entries.map((entry) => entry.slug), status: CMS_STATUS_FILTER_ALL });
    const entryLocalesByEntryId = Object.fromEntries(entries.map((entry) => [entry.id, Array.from(coverage.get(entry.slug) ?? [])]));
    return { initialTree, entries, entryLocalesByEntryId };
  }),
  getAdminSeoOverview: implementation.getAdminSeoOverview.handler(({ context }) => context.consoleReads.seo.overview()),
  getAdminSeoDirectory: implementation.getAdminSeoDirectory.handler(({ input, context }) => context.consoleReads.seo.directory(input)),
  getAdminSeoPage: implementation.getAdminSeoPage.handler(({ input, context }) => context.consoleReads.seo.page(input)),
  getAdminSeoRules: implementation.getAdminSeoRules.handler(async ({ context }) => {
    const basis = await context.consoleReads.seo.pages.readAdminDirectoryBasis();
    const input = await context.consoleReads.seo.checks.prepareInput({ basis });
    return evaluateSeoRules({ input, now: context.consoleReads.seo.now });
  }),
  getAdminSeoSitemap: implementation.getAdminSeoSitemap.handler(async ({ context }) => {
    const basis = await context.consoleReads.seo.pages.readAdminDirectoryBasis();
    const expected = basis.rows.filter((row) => row.seo.includeInSitemap);
    return {
      basis: basis.directory.collectedAt,
      completeness: basis.directory.completeness,
      count: expected.length,
      sitemapUrl: new URL("sitemap.xml", `${basis.context.canonicalSiteUrl.replace(/\/$/u, "")}/`).href,
      entries: expected.slice(0, SEO_CHECK_ADMIN_LIMITS.maxXmlEntries).map((row) => ({
        candidate: row.page.candidate, canonical: row.seo.canonical, lastModified: row.seo.lastModified,
      })),
    };
  }),
  getAdminFeedbackPage: implementation.getAdminFeedbackPage.handler(({ input, context }) => context.consoleReads.feedback.listFeedback(input)),
  getAdminFeedbackDetail: implementation.getAdminFeedbackDetail.handler(async ({ input, context }) => {
    const feedback = await context.consoleReads.feedback.getFeedback({ feedbackId: input.feedbackId });
    const contacts = await context.consoleReads.feedback.listFeedbackContacts(input);
    return { feedback, contacts };
  }),
});

/** @aiPurpose Require named native read capabilities, never a string-addressed or untyped service gateway. @aiUsage The registered provider supplies these lazily inside an admitted request; procedure binding owns no application factories. */
export interface AdminConsoleReadContext {
  operation: OperationContext;
  consoleReads: AdminConsoleReadCapabilities;
}

export interface AdminConsoleReadCapabilities {
  users: Pick<UserAdministration, "getAdminUserDetail">;
  nativeIdentity: Pick<NativeIdentityAdministration, "getAuthenticationMethods" | "getDiagnostics">;
  bans: Pick<AccountBanAdministration, "getUserBanImpact" | "listUserBanEvents">;
  credentials: Pick<UserCredentialAdministration, "getUserCredentials">;
  teams: Pick<AdminTeamReader, "getAdminTeamHeader" | "listTeamMembers" | "listTeamInvitations" | "listTeamApiKeys">;
  apiKeys: Pick<AdminApiKeyAdministration, "listAdminApiKeys" | "getAdminCustomerApiKeys" | "getAdminApiKeyFeatureState">;
  oauthGrants: Pick<AdminOAuthGrants, "listAdminOAuthGrants">;
  apiPresentation: Pick<AdminApiAccessView, "scopeNames" | "endpoints">;
  analytics: AnalyticsStatus;
  resources: {
    get(): readonly ExternalResource[];
    withStripeIdentity(): Promise<readonly ExternalResource[]>;
  };
  config: {
    diagnostics(): ConfigDiagnostics;
    features(): Promise<RuntimeFeatures>;
    history(): Promise<FeatureOverrideChange[]>;
  };
  database: {
    dictionary(input: { locale: Locale }): Promise<DatabaseTableDescription[]>;
    schemaGraph(input: { locale: Locale }): Promise<DatabaseSchemaGraph>;
    inspector: Pick<DatabaseInspector, "list" | "describe">;
  };
  scheduler: SchedulerDiagnostics;
  system: Pick<AdminSystemActions, "getAvailability">;
  cms: {
    entries: Pick<CmsEntryReader, "getEntryLocalesForSlugs">;
    tags: Pick<CmsTagReader, "getCmsTagLocaleCoverage" | "getCmsTagById" | "getCmsTagLocaleSiblings" | "getCmsEntriesByTagId">;
    navigation: CmsNavigationAdminReader;
    collectionForNavigation(input: { navigationKey: CmsNavigationKey }): CollectionsUnion;
    enabledLocales: readonly Locale[];
  };
  seo: {
    overview(): Promise<AdminInventoryResult>;
    directory(input: { query: AdminSeoQuery }): Promise<AdminSeoDirectoryView>;
    page(input: { candidate: CandidateRef }): Promise<AdminSeoPageView>;
    pages: Pick<SeoPageService, "readAdminDirectoryBasis">;
    checks: Pick<SeoCheckService, "prepareInput">;
    now(): number;
  };
  feedback: Pick<FeedbackAdministration, "listFeedback" | "getFeedback" | "listFeedbackContacts">;
}
