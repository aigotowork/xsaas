/** @aiPurpose Preserve live administrator admission while the Admin SPA owns its providers and business data. */
import "server-only";

import type { ReactNode } from "react";
import { requireAdminOrRedirectHome } from "@xsaas/saas-vinext/utils/auth-redirect.ts";

/** @aiPurpose Gate direct management URLs before mounting the shared SPA. @aiUsage Wrap the admin catchall; session bootstrap, messages, shell, AntD and query state belong to the app. */
export default async function AdminLayout({ children }: { children: ReactNode }) {
  await requireAdminOrRedirectHome();
  return children;
}
