import "server-only";
import { implement } from "@orpc/server";
import { preferencesContract } from "@xsaas/saas-server/contracts/browser/preferences.ts";
import type { AccountProfile } from "@xsaas/saas-server/modules/account/contracts.ts";
import { operationMiddleware, type OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";

const implementation = implement(preferencesContract).$context<PreferencesContext>().use(operationMiddleware);

export const preferencesRouter = implementation.router({
  setUserLocale: implementation.setUserLocale.handler(({ input, context }) => {
    // The client remains the locale-cookie writer; a server cookie mutation revalidates the old route.
    return context.account.profile.setUserLocale(input);
  }),
});

interface PreferencesContext {
  operation: OperationContext;
  account: { profile: Pick<AccountProfile, "setUserLocale"> };
}
