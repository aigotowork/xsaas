/** @aiPurpose Retain the native browser OAuth projection without exposing it in machine DTOs. */
import type { OAuthAppSummary } from "@xsaas/saas-server/modules/oauth/index.ts";

export interface OAuthAppBrowserPage {
  apps: Array<OAuthAppSummary & { redirectHosts: string[] }>;
  totalCount: number;
  totalPages: number;
}
