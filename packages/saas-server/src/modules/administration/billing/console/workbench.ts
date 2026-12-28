import type { AdminBillingDependencies } from "../ports";
/** @aiPurpose Authorize billing workbench reads and bind review authors to the live staff account. */
import "server-only";
import { cache } from "react";
import { readAdminBillingCatalog } from "../catalog";
import { queryBillingExceptions, queryBillingAudit, getBillingReviewObject, queryBillingReviews, recordBillingReview, type BillingExceptionQuery, type BillingReviewCommand, type BillingReviewSubject } from "@xsaas/saas-server/modules/billing/queries/index.ts";
import { billingAuditQuerySchema, billingExceptionQuerySchema, billingReviewQuerySchema, billingReviewSubjectSchema, type BillingAuditQuery, type BillingReviewQuery } from "@xsaas/saas-server/modules/billing/schemas/console/workbench.ts";
import { canonical } from "@xsaas/saas-server/modules/billing/ledger/values.ts";
import { z } from "@xsaas/saas-server/contracts/validation.ts";

/** @aiPurpose Read one exception population plus static sale readiness. @aiUsage Workbench RSC; no per-workspace recovery. */
export function readAdminBillingWorkbench({ dependencies, input }: { dependencies: AdminBillingDependencies; input: BillingExceptionQuery }) {
  return readWorkbenchCached(dependencies, canonical(input));
}

/** @aiPurpose Read sequence-ordered stored process events. @aiUsage Audit route only. */
export function readAdminBillingAudit({ dependencies, input }: { dependencies: AdminBillingDependencies; input: BillingAuditQuery }) {
  return readAuditCached(dependencies, canonical(input));
}

/** @aiPurpose Read independent recorded review decisions. @aiUsage Review audit route. */
export function readAdminBillingReviews({ dependencies, input }: { dependencies: AdminBillingDependencies; input: BillingReviewQuery }) {
  return readReviewsCached(dependencies, canonical(input));
}

/** @aiPurpose Read the original review object and its own recorded decisions. @aiUsage Exact-object review detail. */
export function readAdminBillingReviewObject({ dependencies, input }: { dependencies: AdminBillingDependencies; input: {
  subject: BillingReviewSubject;
  reviews: BillingReviewQuery;
} }) {
  return readReviewObjectCached(dependencies, canonical(input));
}

/** @aiPurpose Append a reasoned staff decision without mutating the reviewed facts. @aiUsage Validated safe action only. */
export async function recordAdminBillingReview({ dependencies, input }: { dependencies: AdminBillingDependencies; input: BillingReviewCommand }) {
  const { actorId } = await dependencies.requireAdmin();
  return recordBillingReview({ input, actorId, runtime: dependencies.runtime });
}

const readWorkbenchCached = cache(async (dependencies: AdminBillingDependencies, serialized: string) => {
  await dependencies.requireAdmin();
  const input = billingExceptionQuerySchema.parse(JSON.parse(serialized));
  const [exceptions, catalog] = await Promise.all([
    queryBillingExceptions({ input, runtime: dependencies.runtime }),
    readAdminBillingCatalog({ dependencies }),
  ]);
  return {
    exceptions,
    sales: catalog.sales.filter((sale) => sale.readiness.status !== "ready"),
  };
});

const readAuditCached = cache(async (dependencies: AdminBillingDependencies, serialized: string) => {
  await dependencies.requireAdmin();
  return queryBillingAudit({
    input: billingAuditQuerySchema.parse(JSON.parse(serialized)), runtime: dependencies.runtime });
});

const readReviewsCached = cache(async (dependencies: AdminBillingDependencies, serialized: string) => {
  await dependencies.requireAdmin();
  return queryBillingReviews({
    input: billingReviewQuerySchema.parse(JSON.parse(serialized)), runtime: dependencies.runtime });
});

const reviewObjectInput = z.object({
  subject: billingReviewSubjectSchema,
  reviews: billingReviewQuerySchema,
});
const readReviewObjectCached = cache(async (dependencies: AdminBillingDependencies, serialized: string) => {
  await dependencies.requireAdmin();
  const input = reviewObjectInput.parse(JSON.parse(serialized));
  const object = await getBillingReviewObject({ subject: input.subject, runtime: dependencies.runtime });
  if (!object) {
    return null;
  }
  const reviews = await queryBillingReviews({
    input: {
      ...input.reviews,
      scope: { kind: "target", target: object.target },
      subject: input.subject,
    }, runtime: dependencies.runtime });
  return { object, reviews };
});
