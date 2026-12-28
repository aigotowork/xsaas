/** @aiPurpose Redeem native email proof while keeping response cookies in the invoking transport. */
import "server-only";

import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { assertAuthResponse, callAuthApi } from "@xsaas/saas-server/modules/identity/auth/response.ts";
import type { AccountRecovery, AccountRecoveryAuth } from "./contracts";

/** @aiUsage Supply trusted header ports from an admitted HTTP or browser Action operation. */
export function createVerifyEmail({ auth }: { auth: Pick<AccountRecoveryAuth, "verifyEmail"> }): AccountRecovery["verifyEmail"] {
  return async function verifyEmail({ token, getRequestHeaders, applyResponseHeaders }) {
    if (!getRequestHeaders || !applyResponseHeaders) {
      throw new ActionError("INTERNAL_SERVER_ERROR", { key: "Client.Errors.unexpected" });
    }

    const headers = await getRequestHeaders();
    const response = await callAuthApi(() => auth.verifyEmail({
      query: { token },
      headers,
      asResponse: true,
    }));
    await applyResponseHeaders(response.headers);
    await assertAuthResponse({ response, invalidTokenMessage: "Client.Auth.VerifyEmail.errorTokenNotFound" });
    return { success: true };
  };
}
