/** @aiPurpose Bind system browser operations while preserving native domain and browser effects. */
import "server-only";
import type { AdminSystemActions } from "@xsaas/saas-server/modules/administration/system-actions/index.ts";
import { implement } from "@orpc/server";
import { administrationContract } from "@xsaas/saas-server/contracts/browser/administration.ts";
import { operationMiddleware, type OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";
import { clientAdminSystemFeedbackMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { type AdminSystemActionResult, formatAdminSystemActionFeedback, localizeAdminSystemActionError } from "@xsaas/saas-server/modules/administration/system-actions/index.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";

const implementation = implement({ runSystem: administrationContract.runSystem }).$context<{ operation: OperationContext; systemActions: AdminSystemActions; }>().use(operationMiddleware);

/** @aiPurpose Share the system implementation with generated browser Actions. @aiUsage Supply the common trusted operation context. */
export const administrationSystemRouter = implementation.router({
  runSystem: implementation.runSystem.handler(async ({ input, context }) => {
    const t = await getMessages({ locale: await context.operation.getLocale(), module: clientAdminSystemFeedbackMessages });
    let result: AdminSystemActionResult;
    try {
      result = await context.systemActions.run(input);
    } catch (error) {
      throw localizeAdminSystemActionError({ error, t: t.format });
    }

    // A partial result is still a 200: the panel shows its message as a warning.
    return {
      success: result.partial !== true,
      partial: result.partial === true,
      message: formatAdminSystemActionFeedback({ result, t: t.format }),
    };
  }),
});
