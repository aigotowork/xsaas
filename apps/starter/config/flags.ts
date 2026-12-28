/** @aiPurpose Project runtime feature readiness without duplicate configuration reads. */
import "server-only"

import { cache } from "react"
import { projectPublicConfig } from "./public.ts"
import { getServerConfig } from "@xsaas/app/config/server.ts"
import { getRuntimeFeatures } from "@xsaas/app/config/features/runtime.ts"
import type { PublicConfig } from "@xsaas/app/config/contracts.ts"

export async function isGoogleSSOEnabled() {
  return (await getRuntimeFeatures()).googleLogin.enabled
}

export async function isTurnstileEnabled() {
  return (await getRuntimeFeatures()).turnstile.enabled
}

// Lifecycle processing remains available when new checkouts are disabled.
export function isBillingEnabled() {
  return getServerConfig().features.billing.configured
}

export async function isBillingCheckoutEnabled() {
  return (await getRuntimeFeatures()).billingCheckout.enabled
}

/** @aiPurpose Select public readiness and provider admission from one feature snapshot. @aiUsage RSC and bootstrap readers share this projection; each uncached HTTP invocation rereads live switches. */
export const getPublicConfig = cache(async (): Promise<PublicConfig> => {
  const config = getServerConfig();
  const features = await getRuntimeFeatures();
  return projectPublicConfig({ config, features })
})
