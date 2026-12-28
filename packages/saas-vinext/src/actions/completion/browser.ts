import "server-only";

import { revalidatePath } from "next/cache";
import { ADMIN_API_DOCS_PATH, ADMIN_OAUTH_APPS_PATH, SETTINGS_API_MCP_PATH } from "@xsaas/app/config/constants.ts";

/** Keep framework completion outside reusable native account procedures. */
export function completeAccountAction({ operationId }: CompletionInput): void {
  if (operationId === "revokeConnectedApp") {
    revalidatePath(SETTINGS_API_MCP_PATH);
  }
}

/** Refresh billing views only after a committed staff command. */
export function completeAdminBillingAction({ operationId }: CompletionInput): void {
  if (["executeBillingGrant", "adjustBillingCredits", "revokeBillingGrant", "retryCommerceFulfillment", "recordBillingReview"].includes(operationId)) {
    revalidatePath("/[locale]/admin/billing", "layout");
  }
}

/** Refresh dynamic staff views without making a committed credential change depend on navigation. */
export function completeAdministrationAction({ operationId }: CompletionInput): void {
  if (/^(get|list|count)/.test(operationId)) {
    return;
  }
  revalidatePath("/[locale]/admin", "layout");
  if (["createAdminApiKey", "revokeAdminApiKey", "revokeAdminOAuthGrant"].includes(operationId)) {
    revalidatePath(ADMIN_API_DOCS_PATH);
  }
  if (["setOAuthAppVerified", "deleteOAuthApp"].includes(operationId)) {
    revalidatePath(ADMIN_OAUTH_APPS_PATH);
  }
}

/** Domain services own KV/CDN purges; Actions refresh their framework tree after a CMS write. */
export function completeCmsAction({ operationId }: CompletionInput): void {
  if (!/^(get|list|search|parse|generate)/.test(operationId)) {
    // Deletes and slug changes may remove the previous public address from the response.
    revalidatePath("/[locale]", "layout");
  }
}

interface CompletionInput {
  operationId: string;
}
