/** @aiPurpose Provide a complete inert public deployment config for real runtime-component scenarios. */
import type { PublicConfig } from "@xsaas/app/config/contracts.ts";

/** @aiPurpose Disable external providers until a scenario selects one controlled adapter. @aiUsage Copy only the explicitly varied feature, retaining every native public field. */
export const publicConfigFixture: PublicConfig = {
  authProviders: [], isGoogleSSOEnabled: false, isTurnstileEnabled: false, turnstileSiteKey: null,
  isBillingEnabled: false, isBillingCheckoutEnabled: false, stripePublishableKey: null,
  analytics: { enabled: false, state: "off", measurementId: null },
};
