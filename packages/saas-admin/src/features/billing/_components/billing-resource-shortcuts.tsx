/** @aiPurpose Keep billing provider shortcuts within each page's content and spacing boundary. */

import { Suspense } from "react";
import { ExternalResourceShortcuts } from "@xsaas/saas-admin/features/_components/console/external-resource-shortcuts.tsx";

/** @aiPurpose Load authorized provider context below the page title without blocking billing data. @aiUsage First business block inside a billing AdminPage content region. */
export function BillingResourceShortcuts() {
  return (
    <Suspense fallback={null}>
      <ExternalResourceShortcuts area="billing" />
    </Suspense>
  );
}
