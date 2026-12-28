import type { AdminBillingDependencies } from "../ports";
/** @aiPurpose Keep original Checkout recovery behind live staff and exact Billing target authorization. */
import "server-only";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { getCheckoutRecovery, inspectCheckoutRecovery, recoverCheckoutLink } from "@xsaas/saas-server/modules/billing/commerce/index.ts";
import { checkoutLinkRecoverySchema, checkoutRecoveryInspectSchema, checkoutRecoveryLookupSchema } from "@xsaas/saas-server/modules/billing/schemas/billing-checkout-recovery.ts";
import type { z } from "@xsaas/saas-server/contracts/validation.ts";
import { requireAdminBillingTarget } from "../workspaces";

/** @aiPurpose Read only local original links and retained payment phases; never open a provider. */
export async function readAdminCheckoutRecovery({ dependencies, input }: { dependencies: AdminBillingDependencies; input: z.output<typeof checkoutRecoveryLookupSchema> }) {
  await dependencies.requireAdmin();
  const parsed = checkoutRecoveryLookupSchema.parse(input);
  await requireAdminBillingTarget({ dependencies, input: parsed.target });
  return getCheckoutRecovery({ input: parsed, runtime: dependencies.runtime }).catch(throwLocalizedRecoveryFailure);
}

/** @aiPurpose Explicitly inspect the original account and bounded population after live authorization. */
export async function inspectAdminCheckoutRecovery({ dependencies, input }: { dependencies: AdminBillingDependencies; input: z.output<typeof checkoutRecoveryInspectSchema> }) {
  await dependencies.requireAdmin();
  const parsed = checkoutRecoveryInspectSchema.parse(input);
  await requireAdminBillingTarget({ dependencies, input: parsed.target });
  return inspectCheckoutRecovery({ input: parsed, runtime: dependencies.runtime }).catch(throwLocalizedRecoveryFailure);
}

/** @aiPurpose Replay or recover only the exact original link using trusted current staff identity. */
export async function recoverAdminCheckoutLink({ dependencies, input }: { dependencies: AdminBillingDependencies; input: z.output<typeof checkoutLinkRecoverySchema> }) {
  const { actorId } = await dependencies.requireAdmin();
  const parsed = checkoutLinkRecoverySchema.parse(input);
  await requireAdminBillingTarget({ dependencies, input: parsed.target });
  return recoverCheckoutLink({ input: parsed, actorId, runtime: dependencies.runtime }).catch(throwLocalizedRecoveryFailure);
}

function throwLocalizedRecoveryFailure(error: unknown): never {
  if (error instanceof ActionError) {
    throw new ActionError(error.code, { key: "Client.Admin.Billing.CommerceConsole.checkoutRecoveryFailure" });
  }
  throw error;
}
