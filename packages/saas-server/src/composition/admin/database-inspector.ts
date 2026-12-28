/** @aiPurpose Assemble guarded inspection readers and same-session diagnostics without acquiring resources before validated execution. */
import "server-only";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { createDatabaseInspectorRepo, type DatabaseInspectorRepo } from "@xsaas/saas-server/modules/diagnostics/repository/index.ts";
import { translateMessage } from "@xsaas/i18n/translator.ts";
import { listFeatureOverrideHistory } from "@xsaas/app/config/features/store.ts";
import { createDatabaseInspector, projectDatabaseBalances, projectDatabaseFulfillments, projectDatabaseFeatureChanges, type DatabaseInspector, type DatabaseExecutionClock, type DatabaseDomainReads } from "@xsaas/saas-server/modules/administration/database-inspector/index.ts";

/** @aiPurpose Supply a native inspector after browser admission. @aiUsage The first validated read acquires one request-local D1 session, shared with its later plans. */
export function createApplicationDatabaseInspector(): DatabaseInspector {
  let repo: DatabaseInspectorRepo | undefined;
  const clock: DatabaseExecutionClock = { now: () => new Date(), monotonic: () => performance.now(), createId: () => crypto.randomUUID() };
  return createDatabaseInspector({
    get repo() {
      return repo ??= createDatabaseInspectorRepo({ database: getDB, clock });
    },
    domains: createApplicationDatabaseDomainReads(),
    clock,
    translate: async ({ locale }) => (key) => translateMessage({ locale, key: `Client.Admin.DatabaseScenarios.${key}` }),
  });
}

/** @aiPurpose Bind uninstrumented scenarios to their native domain reads. @aiUsage Each callback retains the original projection and is invoked once per selected scenario. */
export function createApplicationDatabaseDomainReads(): DatabaseDomainReads {
  return {
    async balances({ workspaceId }) {
      const { createApplicationBillingScenarioReader } = await import("../billing/index");
      const rows = await createApplicationBillingScenarioReader().getBalanceSummary({ target: { workspaceId } });
      return projectDatabaseBalances(rows);
    },
    async fulfillments(parameters) {
      const { createApplicationBillingScenarioReader } = await import("../billing/index");
      return projectDatabaseFulfillments(await createApplicationBillingScenarioReader().listFulfillments(parameters));
    },
    async featureChanges({ key }) {
      return projectDatabaseFeatureChanges({ rows: await listFeatureOverrideHistory(), key });
    },
  };
}
