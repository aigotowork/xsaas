"use client";

import { clientAdminShellMessages } from "@xsaas/app/generated/i18n/messages.ts";
/** @aiPurpose Explain the existing cross-location cache purge limitation when credentials are missing. */

import { Alert } from "antd";
import { EDGE_HTML_CACHE_TTL_MINUTES } from "@xsaas/saas-server/runtime/policy/cache/cache-control.ts";
import { useMessages } from "@xsaas/i18n/client.ts";

/** @aiPurpose Preserve cache invalidation setup and TTL warnings. @aiUsage Render when the server reports that zone purge is unavailable. */
export function ZonePurgeMissingAlert() {
  const t = useMessages(clientAdminShellMessages);

  return <Alert type="warning" showIcon message={t.zonePurgeTitle()} description={<div className="space-y-2"><p>{t.zonePurgeSetup()}</p><p>{t.zonePurgeEffect( { minutes: EDGE_HTML_CACHE_TTL_MINUTES })}</p></div>} />;
}
