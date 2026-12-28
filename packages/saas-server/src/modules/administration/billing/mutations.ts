import type { AdminBillingDependencies } from "./ports";
/** @aiPurpose Authorize staff effects and delegate billing rules and persistence to their owning services. */
import "server-only";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { createBillingLedger } from "@xsaas/saas-server/modules/billing/ledger/index.ts";
import { grantPackage, previewGrant, retryFulfillment, revokeGrant } from "@xsaas/saas-server/modules/billing/fulfillment/index.ts";
import { assertDefinitionTarget } from "@xsaas/saas-server/modules/billing/fulfillment/selector.ts";
import type { BillingGrantInput, BillingAdjustmentInput, BillingRevokeInput, BillingRetryInput } from "@xsaas/saas-server/modules/billing/schemas/billing-admin.schema.ts";
import { requireAdminBillingTarget, readBillingWorkspaceHeader } from "./workspaces";

/** @aiPurpose Preview the same rule selection as execution. @aiUsage Bounded grant safe action. */
export async function previewAdminBillingGrant({ dependencies, input }: { dependencies: AdminBillingDependencies; input: BillingGrantInput }) {
  const { actorId } = await dependencies.requireAdmin();
  await requireAdminBillingTarget({ dependencies, input: input.target });
  return withBillingAdminMessage({
    run: () => previewGrant({ ...input, actorId, runtime: dependencies.runtime }),
  });
}

/** @aiPurpose Execute a fixed, idempotent package grant. @aiUsage Execute the exact preview input and key. */
export async function executeAdminBillingGrant({ dependencies, input }: { dependencies: AdminBillingDependencies; input: BillingGrantInput }) {
  const { actorId } = await dependencies.requireAdmin();
  await requireAdminBillingTarget({ dependencies, input: input.target });
  return withBillingAdminMessage({
    run: () => grantPackage({ ...input, actorId, runtime: dependencies.runtime }),
  });
}

/** @aiPurpose Append a reasoned adjustment without touching held or consumed balances. @aiUsage Staff wallet adjustment form. */
export async function adjustAdminBillingCredits({ dependencies, input }: { dependencies: AdminBillingDependencies; input: BillingAdjustmentInput }) {
  const { actorId } = await dependencies.requireAdmin();
  await requireAdminBillingTarget({ dependencies, input: input.target });
  return withBillingAdminMessage({
    run: async () => {
      const wallet = dependencies.runtime.registry.getWallet(input.wallet);
      assertDefinitionTarget({ scope: wallet.scope, target: input.target });
      const result = await createBillingLedger({
        repo: dependencies.runtime.repo.ledger,
        now: () => dependencies.runtime.now,
      }).adjustCredits({
        ...input,
        unit: wallet.unit.id,
        actor: { kind: "user", id: actorId },
        correlationId: input.requestKey,
      });
      if (!result.ok) {
        throw new ActionError(`billing_${result.code}`, {
          key: "Client.Admin.Billing.failure",
        });
      }
      return { ...result.value, requestKey: input.requestKey };
    },
  });
}

/** @aiPurpose Revoke only the grant in the requested scope. @aiUsage Selected grant action. */
export async function revokeAdminBillingGrant({ dependencies, input }: { dependencies: AdminBillingDependencies; input: BillingRevokeInput }) {
  const { actorId } = await dependencies.requireAdmin();
  await requireAdminBillingTarget({ dependencies, input: input.target });
  return withBillingAdminMessage({
    run: () => revokeGrant({ ...input, actorId, runtime: dependencies.runtime }),
  });
}

/** @aiPurpose Recover the original fulfillment identity. @aiUsage Staff blocked fulfillment detail. */
export async function retryAdminBillingFulfillment({ dependencies, input }: { dependencies: AdminBillingDependencies; input: BillingRetryInput }) {
  const { actorId } = await dependencies.requireAdmin();
  await readBillingWorkspaceHeader({ dependencies, input: input.workspaceId });
  return withBillingAdminMessage({
    run: () => retryFulfillment({ ...input, actorId, runtime: dependencies.runtime }),
  });
}

async function withBillingAdminMessage<T>({
  run,
}: {
  run: () => T | Promise<T>;
}): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof ActionError && !error.messageKey) {
      const localized = new ActionError(error.code, {
        key: "Client.Admin.Billing.failure",
      });
      localized.cause = error;
      throw localized;
    }
    throw error;
  }
}
