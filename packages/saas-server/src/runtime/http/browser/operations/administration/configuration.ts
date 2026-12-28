/** @aiPurpose Bind configuration browser operations while preserving native domain and browser effects. */
import "server-only";
import type { FeatureOverride, UpdateFeatureOverrideInput } from "@xsaas/app/config/features/contracts.ts";
import { implement } from "@orpc/server";
import { administrationContract } from "@xsaas/saas-server/contracts/browser/administration.ts";
import { operationMiddleware, type OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";
import { FEATURE_OVERRIDE_ERRORS } from "@xsaas/app/config/features/contracts.ts";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";

const implementation = implement({ updateFeatureOverride: administrationContract.updateFeatureOverride }).$context<{ operation: OperationContext; actorId: string; updateFeatureOverride: (input: UpdateFeatureOverrideInput) => Promise<FeatureOverride>; }>().use(operationMiddleware);

/** @aiPurpose Share the configuration implementation with generated browser Actions. @aiUsage Supply the common trusted operation context. */
export const administrationConfigurationRouter = implementation.router({
  updateFeatureOverride: implementation.updateFeatureOverride.handler(async ({ input, context }) => {
    try {
      return await context.updateFeatureOverride({ ...input, actorId: context.actorId });
    } catch (error) {
      if (error instanceof Error && error.message === FEATURE_OVERRIDE_ERRORS.conflict) {
        throw new ActionError(FEATURE_OVERRIDE_ERRORS.conflict, { key: "Client.Admin.Config.switches.conflict" });
      }
      if (error instanceof Error && error.message === FEATURE_OVERRIDE_ERRORS.invalid) {
        throw new ActionError(FEATURE_OVERRIDE_ERRORS.invalid, { key: "Client.Admin.Config.switches.invalid" });
      }
      // A lost database response can follow a committed write; refresh before another attempt.
      throw new ActionError(FEATURE_OVERRIDE_ERRORS.unavailable, { key: "Client.Admin.Config.switches.unknownResult" });
    }
  }),
});
