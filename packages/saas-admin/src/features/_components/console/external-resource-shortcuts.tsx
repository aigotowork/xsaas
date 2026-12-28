"use client";
import { browserActionClient } from "@xsaas/app/generated/browser/client.ts";
import { useAdminRead } from "@xsaas/saas-admin/runtime/use-admin-read.ts";

import { selectExternalResources, type ResourceArea } from "@xsaas/saas-server/modules/external-resources/index.ts";
import { ExternalResourceLinks } from "./external-resource-links";

/** @aiPurpose Offer the same resource links beside related administration work. @aiUsage Place behind local Suspense in an admin route; the server independently admits the safe resource read. */
export function ExternalResourceShortcuts({ area }: { area: ResourceArea }) {
  const directory = useAdminRead({ key: ["external-resources", area === "billing"], read: (signal) => browserActionClient.getAdminResources({ resolveStripeIdentity: area === "billing" }, { signal }) });
  const resources = selectExternalResources({ resources: directory, area });
  return <ExternalResourceLinks resources={resources} />;
}
