import "server-only";
import { implement } from "@orpc/server";
import { registrationIdentityContract } from "@xsaas/saas-server/contracts/browser/registration-identity.ts";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { assertNotBanned } from "@xsaas/saas-server/modules/account/ban.ts";
import { operationMiddleware, type OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";
import type { AuthActions, RegistrationPolicy } from "@xsaas/saas-server/modules/identity/auth/contracts.ts";
import { assertAuthResponse } from "@xsaas/saas-server/modules/identity/auth/response.ts";
import { isTurnstileEnabled } from "@xsaas/app/config/flags.ts";
import { validateTurnstileToken } from "@xsaas/saas-cloudflare/runtime/validate-captcha.ts";

const registration = implement(registrationIdentityContract).$context<RegistrationContext>().use(operationMiddleware);

export const registrationIdentityRouter = registration.router({
  signUp: registration.signUp.handler(async ({ input, context }) => {
    if (await isTurnstileEnabled() && (!input.captchaToken || !await validateTurnstileToken(input.captchaToken))) {
      throw new ActionError("INPUT_PARSE_ERROR", { key: "Client.Auth.Common.errorCaptcha" });
    }
    await context.registration.assertEmailNotBlocked({ email: input.email });
    const preferredLocale = await context.operation.getLocale();
    await assertAuthResponse({
      response: await context.authActions.call({
        path: "/sign-up/email",
        body: { ...input, name: `${input.firstName} ${input.lastName}`, preferredLocale },
      }),
    });
    return { success: true, verificationRequired: true, preferredLocale };
  }),
  sendVerification: registration.sendVerification.handler(async ({ input, context }) => {
    const session = await context.operation.getCookieSession?.();
    if (session) {
      assertNotBanned(session.user);
      if (session.user.emailVerified) {
        throw new ActionError("PRECONDITION_FAILED", { key: "Client.Auth.Common.errorEmailAlreadyVerified" });
      }
    } else {
      if (!input?.email) {
        throw new ActionError("NOT_AUTHORIZED", { key: "Client.Errors.notAuthenticated" });
      }
      if (await isTurnstileEnabled() && (!input.captchaToken || !await validateTurnstileToken(input.captchaToken))) {
        throw new ActionError("INPUT_PARSE_ERROR", { key: "Client.Auth.Common.errorCaptcha" });
      }
    }
    await assertAuthResponse({
      response: await context.authActions.call({
        path: "/send-verification-email",
        body: { email: session?.user.email ?? input?.email, captchaToken: input?.captchaToken },
      }),
    });
    return { success: true };
  }),
});

export interface RegistrationContext {
  operation: OperationContext;
  authActions: AuthActions;
  registration: RegistrationPolicy;
}
