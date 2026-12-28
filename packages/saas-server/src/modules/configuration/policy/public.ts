import type { AnalyticsConfigurationSummary, AuthProvider, FeatureConfiguration, PublicConfig, ServerConfig } from "@xsaas/saas-server/contracts/configuration.ts";

export function projectPublicConfig({ config, features }: {
  config: ServerConfig;
  features?: Record<"googleLogin" | "githubLogin" | "oidcLogin" | "turnstile" | "billingCheckout", Pick<FeatureConfiguration, "enabled">>;
}): PublicConfig {
  return {
    authProviders: selectAuthProviders({ config, features }),
    isGoogleSSOEnabled: features?.googleLogin.enabled ?? config.features.googleLogin.enabled,
    isTurnstileEnabled: features?.turnstile.enabled ?? config.features.turnstile.enabled,
    turnstileSiteKey: config.turnstile.siteKey ?? null,
    isBillingEnabled: config.features.billing.configured,
    isBillingCheckoutEnabled: features?.billingCheckout.enabled ?? config.features.billing.enabled,
    stripePublishableKey: config.billing.publishableKey ?? null,
    analytics: {
      enabled: config.analytics.browserEnabled,
      state: config.analytics.state,
      measurementId: config.analytics.measurementId ?? null,
    },
  };
}

export function selectAuthProviders({ config, features = config.features }: {
  config: ServerConfig;
  features?: Record<"googleLogin" | "githubLogin" | "oidcLogin", Pick<FeatureConfiguration, "enabled">>;
}): AuthProvider[] {
  const providers: AuthProvider[] = [];
  if (features.googleLogin.enabled && config.features.googleLogin.configured) {
    providers.push({ id: "google", name: "Google", type: "social" });
  }
  if (features.githubLogin.enabled && config.features.githubLogin.configured) {
    providers.push({ id: "github", name: "GitHub", type: "social" });
  }
  if (features.oidcLogin.enabled && config.auth.oidc) {
    providers.push({ id: config.auth.oidc.providerId, name: config.auth.oidc.name, type: "oidc" });
  }
  return providers;
}

export function projectAnalyticsSummary({ config }: { config: Pick<ServerConfig, "analytics"> }): AnalyticsConfigurationSummary {
  return {
    enabled: config.analytics.enabled,
    browserEnabled: config.analytics.browserEnabled,
    serverEnabled: config.analytics.serverEnabled,
    state: config.analytics.state,
    missingKeys: [...config.analytics.missingKeys],
  };
}
