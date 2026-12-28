/** @aiPurpose Match only the native named link recovery action and its exact canonical argument tuple. */
import { z } from "@xsaas/saas-server/contracts/validation.ts";
import { checkoutLinkRecoverySchema } from "@xsaas/saas-server/modules/billing/schemas/billing-checkout-recovery.ts";

const RECOVERY_ACTION_SUFFIX = "#recoverCheckoutLinkAction";
const recoveryArguments = z.tuple([checkoutLinkRecoverySchema]);

export function isCheckoutLinkRecoveryRequest({ method, url, headers, origin, pathname }: {
  method: string; url: string; headers: Record<string, string | undefined>; origin: string; pathname: string;
}): boolean {
  const action = headers["next-action"];
  if (method !== "POST" || !action?.endsWith(RECOVERY_ACTION_SUFFIX) || action !== headers["x-rsc-action"]) {
    return false;
  }
  const parsed = new URL(url);
  return parsed.origin === origin && parsed.pathname === pathname;
}

export function checkoutLinkRecoveryArgument(input: unknown) {
  const parsed = recoveryArguments.safeParse(input);
  return parsed.success ? parsed.data[0] : null;
}
