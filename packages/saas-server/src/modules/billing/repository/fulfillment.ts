/** @aiPurpose Persist immutable Billing effects, source receipts and attempts with their atomic events. */
import "server-only";
import { and, asc, desc, eq, gte, inArray, lte, notInArray, or, lt } from "drizzle-orm";
import type { BillingDatabase } from "./database";
import { billingCommerceRequestTable as requests, billingFulfillmentTable as effects, billingFulfillmentAttemptTable as attempts,
  billingGrantTable as grants } from "@xsaas/saas-server/modules/billing/storage/billing-schema.ts";
import type { Fulfillment } from "@xsaas/saas-server/modules/billing/fulfillment/contracts.ts";
import { targetFields } from "@xsaas/saas-server/modules/billing/ledger/values.ts";
import type { BillingFulfillmentRepo } from "./contracts";
import { commitBillingChange } from "./events";

export function createBillingFulfillmentRepo({ db }: { db: BillingDatabase }): BillingFulfillmentRepo {
  return {
    readReceipt: ({ scopeKey, requestKey }) => db.select({ parameters: requests.parameters }).from(requests)
      .where(and(eq(requests.scopeKey, scopeKey), eq(requests.requestKey, requestKey))).get(),
    async saveReceipt({ target, scopeKey, requestKey, parameters, now }) {
      await db.insert(requests).values({ ...targetFields(target), ...(scopeKey ? { scopeKey } : {}), requestKey, parameters, createdAt: now }).onConflictDoNothing();
    },
    async listSource({ sourceId }) {
      const rows = await db.select().from(effects).where(and(eq(effects.sourceKind, "promotion"), eq(effects.sourceId, sourceId)));
      return rows.map((row) => mapFulfillment({ row, history: [] }));
    },
    listSourceGrantIds: ({ sourceId, target }) => db.select({ grantId: grants.grantId }).from(grants)
      .where(and(eq(grants.sourceKind, "promotion"), eq(grants.sourceId, sourceId), eq(grants.scopeKey, targetFields(target).scopeKey))),
    async ensureEffect({ effect, status, now, event }) {
      const mutation = db.insert(effects).values({ ...targetFields(effect.target), effectKey: effect.key,
        sourceId: effect.sourceId, sourceKind: effect.sourceKind, effectSnapshot: effect, packageId: effect.packageRef.id,
        packageRevision: effect.packageRef.revision, effectId: effect.effect.id, dueAt: effect.startsAt, expiresAt: effect.expiresAt,
        status, createdAt: now, updatedAt: now }).onConflictDoNothing().toSQL();
      await commitBillingChange({ db, mutations: [mutation], event });
      const row = await db.select().from(effects).where(eq(effects.effectKey, effect.key)).get();
      return row ? mapFulfillment({ row, history: [] }) : null;
    },
    async changeSourceEffect({ fulfillmentId, status, code, now, event }) {
      await commitBillingChange({ db, mutations: [db.update(effects).set({ status, ...(code === undefined ? {} : { code }), nextAttemptAt: null, updatedAt: now })
        .where(and(eq(effects.id, fulfillmentId), notInArray(effects.status, status === "blocked" ? ["succeeded", "canceled"] : ["canceled"]))).toSQL()], event });
    },
    async beginAttempt({ fulfillmentId, requestKey, actorId, reason, now }) {
      await db.insert(attempts).values({ fulfillmentId, requestKey, actorId, reason, startedAt: now, outcome: "processing" }).onConflictDoNothing();
      return db.select({ id: attempts.id, actorId: attempts.actorId, reason: attempts.reason, endedAt: attempts.endedAt })
        .from(attempts).where(and(eq(attempts.fulfillmentId, fulfillmentId), eq(attempts.requestKey, requestKey))).get();
    },
    async claimEffect({ fulfillmentId, now }) {
      const claimed = await db.update(effects).set({ status: "processing", updatedAt: now })
        .where(and(eq(effects.id, fulfillmentId), notInArray(effects.status, ["succeeded", "canceled"]))).returning({ id: effects.id });
      return claimed.length > 0;
    },
    async finishAttempt({ fulfillmentId, attemptId, status, code, grantId, nextAttemptAt, now, event }) {
      await commitBillingChange({ db, mutations: [
        db.update(attempts).set({ endedAt: now, outcome: status, code }).where(eq(attempts.id, attemptId)).toSQL(),
        db.update(effects).set({ status, grantId, code, nextAttemptAt, updatedAt: now })
          .where(and(eq(effects.id, fulfillmentId), inArray(effects.status, ["processing", "retry_wait", "blocked"]))).toSQL(),
      ], event });
    },
    async get({ workspaceId, fulfillmentId }) {
      const row = await db.select().from(effects).where(and(eq(effects.workspaceId, workspaceId), eq(effects.id, fulfillmentId))).get();
      if (!row) {
        return null;
      }
      const history = await db.select().from(attempts).where(eq(attempts.fulfillmentId, row.id)).orderBy(asc(attempts.startedAt), asc(attempts.id));
      return mapFulfillment({ row, history });
    },
    async list({ workspaceId, target, status, from, until, limit, after }) {
      const rows = await db.select().from(effects).where(and(eq(effects.workspaceId, workspaceId),
        target ? eq(effects.scopeKey, targetFields(target).scopeKey) : undefined, status ? eq(effects.status, status) : undefined,
        from === undefined ? undefined : gte(effects.createdAt, from), until === undefined ? undefined : lt(effects.createdAt, until),
        after ? or(lt(effects.createdAt, after.time), and(eq(effects.createdAt, after.time), lt(effects.id, after.id))) : undefined))
        .orderBy(desc(effects.createdAt), desc(effects.id)).limit(limit);
      return rows.map((row) => ({ ...mapFulfillment({ row, history: [] }), createdAt: row.createdAt }));
    },
    listDue: ({ target, now, limit }) => db.select({ id: effects.id, workspaceId: effects.workspaceId }).from(effects)
      .where(and(target ? eq(effects.scopeKey, targetFields(target).scopeKey) : undefined, lte(effects.dueAt, now),
        or(inArray(effects.status, ["scheduled", "pending", "processing"]), and(eq(effects.status, "retry_wait"), lte(effects.nextAttemptAt, now)))))
      .orderBy(asc(effects.dueAt), asc(effects.id)).limit(limit),
  };
}

function mapFulfillment({ row, history }: { row: typeof effects.$inferSelect; history: Array<typeof attempts.$inferSelect> }): Fulfillment {
  return { id: row.id, workspaceId: row.workspaceId, sourceId: row.sourceId, status: row.status as Fulfillment["status"], code: row.code,
    effect: row.effectSnapshot, grantId: row.grantId, attempts: history.map((attempt) => ({ id: attempt.id, startedAt: attempt.startedAt,
      endedAt: attempt.endedAt, actorId: attempt.actorId, outcome: attempt.outcome as Fulfillment["attempts"][number]["outcome"], code: attempt.code })) };
}
