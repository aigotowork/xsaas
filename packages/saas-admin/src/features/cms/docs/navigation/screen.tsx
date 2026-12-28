import type { AdminScreenInput } from "@xsaas/saas-admin/composition/contracts.ts";
/** @aiPurpose Redirect the legacy docs navigation entry while retaining supported node context. */
import { redirect } from "@xsaas/saas-admin/runtime/errors.ts";

/** @aiPurpose Preserve authenticated legacy navigation links and their entry selection. @aiUsage The configured navigation route remains the actual editor. */
export async function loadScreen({ params, searchParams }: AdminScreenInput) {

  const { locale } = params;
  const query = searchParams;
  const context = new URLSearchParams();
  for (const key of ["entryId", "node", "panel"] as const) {
    const value = query[key];
    if (typeof value === "string") {
      context.set(key, value);
    }
  }
  const suffix = context.size > 0 ? `?${context.toString()}` : "";
  return redirect({ href: `/admin/cms/navigation/docs${suffix}`, locale });
}

