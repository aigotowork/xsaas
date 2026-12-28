/** @aiPurpose Own the native password/session failure vocabulary without registration or proof messages. */
import "server-only";
import { ActionError, type ActionErrorMessageKey } from "@xsaas/saas-server/contracts/action-error.ts";
import { readAuthErrorCode, throwAuthResponseFailure } from "./response-core";

const PASSWORD_FAILURES: Readonly<Partial<Record<string, { code: string; key: ActionErrorMessageKey }>>> = {
  INVALID_EMAIL_OR_PASSWORD: { code: "NOT_AUTHORIZED", key: "Client.Auth.SignIn.errorInvalidCredentials" },
  INVALID_PASSWORD: { code: "NOT_AUTHORIZED", key: "Client.Auth.SignIn.errorInvalidCredentials" },
  EMAIL_NOT_VERIFIED: { code: "FORBIDDEN", key: "Client.Auth.SignIn.errorEmailNotVerified" },
  ACCOUNT_BANNED: { code: "FORBIDDEN", key: "Client.Auth.SignIn.errorAccountSuspended" },
  USER_BANNED: { code: "FORBIDDEN", key: "Client.Auth.SignIn.errorAccountSuspended" },
};

export function getPasswordAuthFailure(code: string | null) {
  return code !== null && Object.hasOwn(PASSWORD_FAILURES, code) ? PASSWORD_FAILURES[code] : undefined;
}

export async function assertPasswordAuthResponse({ response }: { response: Response }): Promise<void> {
  if (response.ok) {
    return;
  }
  const code = await readAuthErrorCode(response);
  const failure = getPasswordAuthFailure(code === "USER_NOT_FOUND" ? "INVALID_EMAIL_OR_PASSWORD" : code);
  if (failure) {
    throw new ActionError<string>(failure.code, { key: failure.key });
  }
  throwAuthResponseFailure(response);
}
