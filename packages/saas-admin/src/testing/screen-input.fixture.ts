import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import type { AdminScreenInput } from "../composition/contracts";

/** @aiPurpose Supply an explicit route input in screen tests without framework request globals. @aiUsage Override URL state, actor or signal for the scenario being exercised. */
export function adminScreenInput(input: Partial<AdminScreenInput> = {}): AdminScreenInput {
  const locale = input.locale ?? DEFAULT_LOCALE;
  return { locale, params: { locale }, searchParams: {}, signal: new AbortController().signal, actor: { userId: "admin-fixture" }, ...input };
}
