/** @aiPurpose Assemble typed stored-fact readers on one application-selected session. */
import type { DrizzleD1Database } from "drizzle-orm/d1";
import type { BillingStaffQueriesRepo } from "./contracts";
import { listAdminPurchases, listAdminPaymentFacts } from "./query-commerce";
import { listAdminFulfillments, listAdminFulfillmentAttempts, readEffectPayment } from "./query-fulfillments";
import { listAdminSubscriptions } from "./query-subscriptions";
import { lookupBillingObject } from "./query-lookup";
import { findAssetWorkspaces, listAssetGrants } from "./query-assets";
import { listAdminOperations, getAdminOperation } from "./query-operations";
import { listOperationAllocations } from "./query-allocations";
import { queryBillingExceptions } from "./query-exceptions";
import { queryBillingAudit } from "./query-audit";
export function createBillingStaffQueriesRepo({ db }: { db: DrizzleD1Database }): BillingStaffQueriesRepo {
  return {
    listPurchases: ({ input, now }) => listAdminPurchases({ input, context: { db, now } }),
    listPaymentFacts: ({ input, now }) => listAdminPaymentFacts({ input, context: { db, now } }),
    listFulfillments: ({ input, relation, now }) => listAdminFulfillments({ input, relation, context: { db, now } }),
    listAttempts: ({ input, now }) => listAdminFulfillmentAttempts({ input, context: { db, now } }),
    readEffectPayment: ({ input }) => readEffectPayment({ input, context: { db, now: 0 } }),
    listSubscriptions: ({ input, now }) => listAdminSubscriptions({ input, context: { db, now } }),
    lookupLocal: ({ input, now }) => lookupBillingObject({ input, context: { db, now } }),
    findWorkspaces: ({ input, now }) => findAssetWorkspaces({ input, context: { db, now } }),
    listGrants: ({ input, now }) => listAssetGrants({ input, context: { db, now } }),
    listOperations: ({ input, now }) => listAdminOperations({ input, context: { db, now } }),
    getOperation: ({ input }) => getAdminOperation({ input, context: { db, now: 0 } }),
    listAllocations: ({ input, now }) => listOperationAllocations({ input, context: { db, now } }),
    listExceptions: ({ input, rule, now }) => queryBillingExceptions({ input, rule, context: { db, now } }),
    listAudit: ({ input, now }) => queryBillingAudit({ input, context: { db, now } }),
  };
}
