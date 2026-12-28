/** @aiPurpose Compose the external resource directory from deployment configuration for an authorized request. */
import "server-only";

import { cache } from "react";

import { getServerConfig } from "@xsaas/app/config/server.ts";
import { resolveExternalResources, type CloudflareResourceMetadata, type ExternalResource } from "@xsaas/saas-server/modules/external-resources/index.ts";

declare const __EXTERNAL_RESOURCE_METADATA__: CloudflareResourceMetadata;

const STRIPE_ACCOUNT_TIMEOUT_MS = 1500;

/** @aiPurpose Project configured resource identities into safe administration links. @aiUsage Call only after a platform-admin guard; cached within the React request. */
export const getExternalResources = cache(function getExternalResources(): readonly ExternalResource[] {
  return resolveConfiguredResources({});
});

/** @aiPurpose Optionally identify the Stripe credential account without blocking unrelated resource consumers. @aiUsage Authorized billing shortcuts and the directory await this request-cached, bounded read; provider errors retain configured links. */
export const getExternalResourcesWithStripeIdentity = cache(async function getExternalResourcesWithStripeIdentity(): Promise<readonly ExternalResource[]> {
  let credentialAccountId: string | undefined;
  if (getServerConfig().billing.secretKey) {
    try {
      const { requireApplicationBilling } = await import("@xsaas/saas-server/composition/billing/application.ts");
      const stripe = await requireApplicationBilling().getProvider();
      const account = await stripe.accounts.retrieve(null, {}, { timeout: STRIPE_ACCOUNT_TIMEOUT_MS, maxNetworkRetries: 0 });
      credentialAccountId = account.id;
    } catch {
      // Optional navigation discovery must not turn a provider failure into a failed admin page.
    }
  }
  return resolveConfiguredResources({ credentialAccountId });
});

function resolveConfiguredResources({ credentialAccountId }: { credentialAccountId?: string }): readonly ExternalResource[] {
  const config = getServerConfig();
  return resolveExternalResources({ input: {
    cloudflare: {
      accountId: config.cloudflare.accountId,
      zoneId: config.cloudflare.zoneId,
      turnstileSiteKey: config.turnstile.siteKey,
      metadata: __EXTERNAL_RESOURCE_METADATA__,
    },
    stripe: { accountId: config.billing.accountId, credentialAccountId, expectedMode: config.billing.expectedMode,
      mode: config.billing.mode, priceKeys: Object.keys(config.billing.prices) },
    google: {
      projectId: config.resources.googleCloudProjectId,
      analyticsPropertyId: config.resources.analyticsPropertyId,
      searchConsoleProperty: config.resources.searchConsoleProperty,
    },
    github: { repository: config.resources.githubRepository },
  } });
}
