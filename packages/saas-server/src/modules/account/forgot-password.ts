/** @aiPurpose Request native password recovery from any admitted operation transport. */
import "server-only";

import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { assertAuthResponse, callAuthApi } from "@xsaas/saas-server/modules/identity/auth/response.ts";
import type { AccountRecovery } from "./contracts";
import type { AccountRecoveryDependencies } from "./ports";

/** @aiUsage Call after operation admission and validation; native auth owns recovery proof and mail. */
export function createForgotPassword({ auth, captcha }: AccountRecoveryDependencies): AccountRecovery["forgotPassword"] {
  return async function forgotPassword({ input, getRequestHeaders }) {
    if (await captcha.isEnabled() && (!input.captchaToken || !await captcha.validate(input.captchaToken))) {
      throw new ActionError("INPUT_PARSE_ERROR", { key: "Client.Auth.Common.errorCaptcha" });
    }

    const headers = await getRequestHeaders?.();
    const response = await callAuthApi(() => auth.requestPasswordReset({
      body: { email: input.email },
      headers,
      asResponse: true,
    }));
    await assertAuthResponse({ response });
    return { success: true };
  };
}
