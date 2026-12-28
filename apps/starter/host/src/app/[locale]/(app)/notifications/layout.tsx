/** @aiPurpose Preserve inbox-entry admission while the product SPA owns notification behavior. */
import type { ReactNode } from "react";
import { getCurrentSession } from "@xsaas/saas-vinext/utils/auth.ts";
import { redirectToSignIn } from "@xsaas/saas-vinext/utils/auth-redirect.ts";

/** @aiPurpose Gate this product entry without supplying business data. @aiUsage Wrap the product catchall; messages, session bootstrap and chrome belong to the SPA. */
export default async function NotificationsLayout({ children }: { children: ReactNode }) {
  const session = await getCurrentSession();
  if (!session) {
    return redirectToSignIn("/notifications");
  }
  return children;
}
