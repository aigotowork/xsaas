import type { AdminScreenInput } from "@xsaas/saas-admin/composition/contracts.ts";
/** @aiPurpose Keep the legacy diagnostics URL behind admin authorization without exposing raw environment values. */
import { redirect } from "@xsaas/saas-admin/runtime/errors.ts";

/**
 * @aiPurpose Redirect the former environment inspector to safe configuration diagnostics.
 * @aiUsage Preserve existing admin bookmarks and the current URL locale.
 */
export async function loadScreen({ locale: contextLocale }: AdminScreenInput) {

  return redirect({ href: "/admin/config", locale: await Promise.resolve(contextLocale) });
}
