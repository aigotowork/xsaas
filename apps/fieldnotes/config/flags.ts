/** @aiPurpose Describe only the optional capabilities installed by Fieldnotes' password/workspace application. */
import "server-only";
import type { PublicConfig } from "@xsaas/saas-server/contracts/configuration.ts";

export async function getPublicConfig(): Promise<PublicConfig> {
  return {
    authProviders: [], isGoogleSSOEnabled: false, isTurnstileEnabled: false, turnstileSiteKey: null,
    isBillingEnabled: false, isBillingCheckoutEnabled: false, stripePublishableKey: null,
    analytics: { enabled: false, state: "off", measurementId: null },
  };
}

export function isTurnstileEnabled(): Promise<boolean> {
  return Promise.resolve(false);
}
