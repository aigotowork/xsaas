/** @aiPurpose Share native password recovery between the public contract and generated Server Action. */
import "server-only";

import type { AccountRecovery } from "./contracts";
import type { AccountRecoveryDependencies } from "./ports";
import { createForgotPassword } from "./forgot-password";
import { createVerifyEmail } from "./verify-email";
import { assertAuthResponse, callAuthApi } from "@xsaas/saas-server/modules/identity/auth/response.ts";
import type { ResetPasswordInput } from "@xsaas/saas-server/modules/identity/schemas/authentication/reset-password.schema.ts";

/** Native Better Auth owns D1 proof, credential replacement and session revocation. */
export function createAccountRecovery({ auth, captcha }: AccountRecoveryDependencies): AccountRecovery {
  return { resetPassword, forgotPassword: createForgotPassword({ auth, captcha }), verifyEmail: createVerifyEmail({ auth }) };

  /** @aiPurpose Redeem a native reset token and update the credential account. @aiUsage Call from a rate-limited entrypoint; no App Router request scope is required. */
  async function resetPassword({ token, password }: ResetPasswordInput): Promise<{ success: true }> {
    const response = await callAuthApi(() => auth.resetPassword({
      body: { token, newPassword: password },
      asResponse: true,
    }));
    await assertAuthResponse({ response, invalidTokenMessage: "Client.Auth.ResetPassword.errorInvalidToken" });

    return { success: true };
  }
}
