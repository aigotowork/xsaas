/** @aiPurpose D1 persistence for stable Stripe discount operations and conditional leases. */
import "server-only";
import { and, asc, eq, gt } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { promotionDiscountResourceTable as resources } from "@xsaas/saas-server/modules/promotion/storage/promotion-schema.ts";
import type { DiscountResource } from "@xsaas/saas-server/modules/promotion/discounts/resources/model.ts";
import type { DiscountResourcesRepo } from "./contracts";
import { DISCOUNT_RESOURCE_LIMITS } from "@xsaas/saas-server/modules/promotion/discounts/resources/limits.ts";

/** @aiPurpose Create a D1 resource store. @aiUsage Reads use a primary-consistent session; replace is guarded by the persisted version. */
export function createD1DiscountResourcesRepo({ database }: { database: D1DatabaseSession }): DiscountResourcesRepo {
  const db = drizzle(database);
  const repo: DiscountResourcesRepo = {
    async insert({ resource }) {
      const inserted = await db.insert(resources).values(resource).onConflictDoNothing().returning().get();
      if (inserted) {
        return inserted;
      }
      const previous = await repo.getByRequest({ scope: { provider: "stripe", accountId: resource.accountId, mode: resource.mode }, requestKey: resource.requestKey });
      if (previous) {
        return previous;
      }
      if (resource.providerObjectId !== null) {
        const linked = await db.select().from(resources).where(and(eq(resources.accountId, resource.accountId), eq(resources.mode, resource.mode),
          eq(resources.kind, resource.kind), eq(resources.providerObjectId, resource.providerObjectId))).get();
        if (linked) {
          return linked;
        }
      }
      throw new Error("promotion_resource_insert_conflict");
    },
    async get({ operationId }) {
      return await db.select().from(resources).where(eq(resources.operationId, operationId)).get() ?? null;
    },
    async getByRequest({ scope, requestKey }) {
      return await db.select().from(resources).where(and(eq(resources.accountId, scope.accountId), eq(resources.mode, scope.mode), eq(resources.requestKey, requestKey))).get() ?? null;
    },
    async list({ scope, status, kind, desiredState, page }) {
      const requested = page?.limit ?? DISCOUNT_RESOURCE_LIMITS.defaultPageSize;
      const limit = Number.isSafeInteger(requested) ? Math.min(DISCOUNT_RESOURCE_LIMITS.couponPage, Math.max(1, requested)) : DISCOUNT_RESOURCE_LIMITS.defaultPageSize;
      const rows: DiscountResource[] = await db.select().from(resources).where(and(
        scope ? eq(resources.accountId, scope.accountId) : undefined,
        scope ? eq(resources.mode, scope.mode) : undefined,
        status ? eq(resources.status, status) : undefined,
        kind ? eq(resources.kind, kind) : undefined,
        desiredState ? eq(resources.desiredState, desiredState) : undefined,
        page?.cursor ? gt(resources.operationId, page.cursor) : undefined,
      )).orderBy(asc(resources.operationId)).limit(limit + 1);
      return { items: rows.slice(0, limit), nextCursor: rows.length > limit ? rows[limit - 1].operationId : null };
    },
    async replace({ resource, expectedVersion }) {
      const updated = await db.update(resources).set(resource).where(and(eq(resources.operationId, resource.operationId), eq(resources.version, expectedVersion))).returning({ operationId: resources.operationId }).get();
      return updated !== undefined;
    },
  };
  return repo;
}
