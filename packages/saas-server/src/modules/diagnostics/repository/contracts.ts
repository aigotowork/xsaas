import type { DatabaseObservation } from "@xsaas/saas-server/modules/administration/database-inspector/model.ts";
import type { DatabaseInspectionQuery } from "@xsaas/saas-server/modules/administration/database-inspector/contracts.ts";
import type { DatabaseQueryGraph, DatabaseQueryPlan } from "@xsaas/saas-server/modules/administration/database-inspector/explorer-contracts.ts";

export interface DatabaseInspectorRepo {
  /** Describe and bind discovered queries without acquiring a database session. */
  queries: readonly DatabaseInspectionQuery[];
  /** Diagnose captured statements using the same session without repeating the target SELECT. */
  collect(input: { observation: DatabaseObservation; queryGraph: DatabaseQueryGraph }): Promise<DatabaseQueryPlan[]>;
}
