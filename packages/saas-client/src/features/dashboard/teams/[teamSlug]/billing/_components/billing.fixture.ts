/** @aiPurpose Share deterministic customer identity, configuration and catalog messages across Billing stories. */
import { DEFAULT_LOCALE, isKnownLocale } from "@xsaas/app/config/i18n/config.ts";
import { clientCommonMessages, clientDashboardBillingMessages, clientPromotionCustomerMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { usePublicConfigStore } from "@xsaas/saas-client/runtime/state/public-config.ts";

export const BILLING_PREVIEW_TEAM_ID = "billing-story-workspace";

export async function billingMessages(locale: unknown) {
  const selectedLocale = typeof locale === "string" && isKnownLocale(locale) ? locale : DEFAULT_LOCALE;
  const [billing, common, promotion] = await Promise.all([
    getMessages({ locale: selectedLocale, module: clientDashboardBillingMessages }),
    getMessages({ locale: selectedLocale, module: clientCommonMessages }),
    getMessages({ locale: selectedLocale, module: clientPromotionCustomerMessages }),
  ]);
  return { billing, common, promotion, locale: selectedLocale };
}

export function prepareBillingPreview({ checkoutEnabled = true }: { checkoutEnabled?: boolean } = {}) {
  const previous = usePublicConfigStore.getState().publicConfig;
  const storageKey = `billing-checkout:${BILLING_PREVIEW_TEAM_ID}`;
  const previousDraft = sessionStorage.getItem(storageKey);
  sessionStorage.removeItem(storageKey);
  usePublicConfigStore.setState({ publicConfig: {
    authProviders: [], isGoogleSSOEnabled: false, isTurnstileEnabled: false, turnstileSiteKey: null,
    isBillingEnabled: true, isBillingCheckoutEnabled: checkoutEnabled, stripePublishableKey: null,
    analytics: { enabled: false, state: "off", measurementId: null },
  } });
  return () => {
    usePublicConfigStore.setState({ publicConfig: previous });
    if (previousDraft === null) {
      sessionStorage.removeItem(storageKey);
    } else {
      sessionStorage.setItem(storageKey, previousDraft);
    }
  };
}
