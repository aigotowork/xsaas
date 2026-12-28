import type { AdminBillingDependencies } from "./ports";
/** @aiPurpose Compose live-authorized workspace inspection from billing service contracts. */
import "server-only";
import { cache } from "react";
import { assertBillingResourceTarget } from "@xsaas/saas-server/modules/billing/access/authorize.ts";
import type { BillingTarget } from "@xsaas/saas-server/modules/billing/catalog/contracts.ts";
import { createBillingLedger } from "@xsaas/saas-server/modules/billing/ledger/index.ts";
import type { PageInput } from "@xsaas/saas-server/modules/billing/ledger/contracts.ts";
import { listFulfillments, getFulfillment } from "@xsaas/saas-server/modules/billing/fulfillment/index.ts";
import type { BillingAdminHistoryInput } from "@xsaas/saas-server/modules/billing/schemas/billing-admin.schema.ts";

const HISTORY_PAGE_SIZE = 25;

/** @aiPurpose Read workspace identity once per request after live staff authorization. @aiUsage Workspace page and mutation guards. */
const readBillingWorkspaceHeaderCached = cache(async (dependencies: AdminBillingDependencies, workspaceId: string) => {
  await dependencies.requireAdmin();
  const header = await dependencies.getWorkspace({ workspaceId });
  return { id: header.id, name: header.name, slug: header.slug };
});

/** @aiPurpose Validate staff target ownership before billing services see it. @aiUsage All scoped staff reads and effects. */
export async function requireAdminBillingTarget({ dependencies, input: target }: { dependencies: AdminBillingDependencies; input: BillingTarget }) {
  await readBillingWorkspaceHeader({ dependencies, input: target.workspaceId });
  return assertBillingResourceTarget({ target, adapters: dependencies.adapters });
}

/** @aiPurpose Supply form choices from fixed released terms. @aiUsage Staff workspace forms. */
export async function readBillingChoices({ dependencies }: { dependencies: AdminBillingDependencies }) {
  await dependencies.requireAdmin();
  const { packages, wallets } = dependencies.runtime.registry.document;
  return { packages, wallets };
}

/** @aiPurpose Read one bounded billing stream without multiplying events into consumption totals. @aiUsage Filtered workspace history. */
export async function readBillingHistory({ dependencies, input: {
  workspaceId,
  input,
} }: { dependencies: AdminBillingDependencies; input: {
  workspaceId: string;
  input: BillingAdminHistoryInput;
} }) {
  const target = await requireAdminBillingTarget({ dependencies, input: {
    workspaceId,
    resource:
      input.resourceKind && input.resourceId
        ? { kind: input.resourceKind, id: input.resourceId }
        : undefined,
  } });
  const page: PageInput = {
    target,
    limit: HISTORY_PAGE_SIZE,
    cursor: input.cursor,
    state: input.state,
    type: input.type,
    operationId: input.operationId,
    from: input.from,
    until: input.until,
  };
  const ledger = createBillingLedger({ repo: dependencies.runtime.repo.ledger, now: () => dependencies.runtime.now });
  switch (input.view) {
    case "balances":
      return {
        view: "balances" as const,
        items: await ledger.getBalanceSummary({ target }),
        nextCursor: null,
      };
    case "buckets":
      return { view: "buckets" as const, ...(await ledger.listBuckets(page)) };
    case "operations":
      return {
        view: "operations" as const,
        ...(await ledger.listOperations(page)),
      };
    case "ledger":
      return { view: "ledger" as const, ...(await ledger.listLedger(page)) };
    case "events":
      return { view: "events" as const, ...(await ledger.listEvents(page)) };
    case "fulfillments":
      return {
        view: "fulfillments" as const,
        ...(await listFulfillments({
          target,
          status: input.status,
          from: input.from,
          until: input.until,
          limit: HISTORY_PAGE_SIZE,
          cursor: input.cursor, runtime: dependencies.runtime })),
      };
    default:
      return { view: "grants" as const, ...(await ledger.listGrants(page)) };
  }
}

/** @aiPurpose Inspect an original fulfillment in its workspace. @aiUsage Contextual staff detail. */
export async function readAdminFulfillment({ dependencies, input }: { dependencies: AdminBillingDependencies; input: {
  workspaceId: string;
  fulfillmentId: string;
} }) {
  await readBillingWorkspaceHeader({ dependencies, input: input.workspaceId });
  return getFulfillment({ ...input, runtime: dependencies.runtime });
}

/** @aiPurpose Inspect a scoped operation with its corresponding ledger and events. @aiUsage Contextual staff detail. */
export async function readAdminBillingOperation({ dependencies, input: {
  target,
  operationId,
} }: { dependencies: AdminBillingDependencies; input: {
  target: BillingTarget;
  operationId: string;
} }) {
  await requireAdminBillingTarget({ dependencies, input: target });
  const ledger = createBillingLedger({ repo: dependencies.runtime.repo.ledger, now: () => dependencies.runtime.now });
  return ledger.getOperation({ target, operationId });
}

export function readBillingWorkspaceHeader({ dependencies, input }: { dependencies: AdminBillingDependencies; input: string }) {
  return readBillingWorkspaceHeaderCached(dependencies, input);
}
