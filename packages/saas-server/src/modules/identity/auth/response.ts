/** @aiPurpose Translate native authentication failures into stable, localized application errors. */
import "server-only";

import { ActionError, type ActionErrorMessageKey } from "@xsaas/saas-server/contracts/action-error.ts";
import { getPasswordAuthFailure } from "./password-response";
import { readAuthErrorCode, throwAuthResponseFailure } from "./response-core";

export { callAuthApi } from "./response-core";

const AUTH_FAILURES: Readonly<Partial<Record<string, { code: string; key: ActionErrorMessageKey }>>> = {
  USER_ALREADY_EXISTS: { code: "CONFLICT", key: "Client.Auth.SignUp.errorEmailTaken" },
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: { code: "CONFLICT", key: "Client.Auth.SignUp.errorEmailTaken" },
  EMAIL_BLOCKED: { code: "FORBIDDEN", key: "Client.Auth.SignUp.errorEmailNotAllowed" },
  CAPTCHA_REQUIRED: { code: "INPUT_PARSE_ERROR", key: "Client.Auth.Common.errorCaptcha" },
  INVALID_CAPTCHA: { code: "INPUT_PARSE_ERROR", key: "Client.Auth.Common.errorCaptcha" },
  EMAIL_ALREADY_VERIFIED: { code: "PRECONDITION_FAILED", key: "Client.Auth.Common.errorEmailAlreadyVerified" },
};

interface AuthResponseOptions {
  response: Response;
  invalidTokenMessage?: "Client.Auth.ResetPassword.errorInvalidToken" | "Client.Auth.VerifyEmail.errorTokenNotFound";
}

/** @aiPurpose Keep provider messages out of user-facing errors. @aiUsage Check a native auth response before treating the mutation as successful. */
export async function assertAuthResponse({ response, invalidTokenMessage }: AuthResponseOptions): Promise<void> {
  if (response.ok) {
    return;
  }

  const code = await readAuthErrorCode(response);
  const failure = getPasswordAuthFailure(code) ?? (code !== null && Object.hasOwn(AUTH_FAILURES, code) ? AUTH_FAILURES[code] : undefined);
  if (failure) {
    throw new ActionError<string>(failure.code, { key: failure.key });
  }
  assertAuthTokenResponse({ code, invalidTokenMessage });

  if (invalidTokenMessage && (response.status === 400 || response.status === 401 || response.status === 404)) {
    throw new ActionError("NOT_FOUND", { key: invalidTokenMessage });
  }

  throwAuthResponseFailure(response);
}

function assertAuthTokenResponse({ code, invalidTokenMessage }: {
  code: string | null;
  invalidTokenMessage: AuthResponseOptions["invalidTokenMessage"];
}): void {
  switch (code) {
    case "USER_NOT_FOUND":
      if (invalidTokenMessage) {
        throw new ActionError("NOT_FOUND", { key: invalidTokenMessage });
      }
      throw new ActionError("NOT_AUTHORIZED", { key: "Client.Auth.SignIn.errorInvalidCredentials" });
    case "TOKEN_EXPIRED":
      throw new ActionError("PRECONDITION_FAILED", {
        key: invalidTokenMessage === "Client.Auth.ResetPassword.errorInvalidToken"
          ? "Client.Auth.ResetPassword.errorTokenExpired"
          : invalidTokenMessage ?? "Client.Auth.VerifyEmail.errorTokenNotFound",
      });
    case "INVALID_TOKEN":
    case "TOKEN_NOT_FOUND":
    case "EMAIL_TOKEN_EXPIRED":
      throw new ActionError("NOT_FOUND", { key: invalidTokenMessage ?? "Client.Auth.VerifyEmail.errorTokenNotFound" });
    default:
      break;
  }
}

