/** @aiPurpose Validate declared CTA activations using the shared event contract and no content extraction. */
import { createAnalyticsEvent } from "../catalog/events";
import type { AnalyticsPolicy } from "../contracts";

/**
 * @aiPurpose Accept only enabled native activations with two explicitly declared analytics attributes.
 * @aiUsage The DOM delegate supplies only these attributes and activation facts, never text, href or values.
 */
export function selectBrowserCta({ cta, placement, disabled, trusted, primary, prevented, nativeControl, locale, policy }: {
  cta: string | null;
  placement: string | null;
  disabled: boolean;
  trusted: boolean;
  primary: boolean;
  prevented: boolean;
  nativeControl: boolean;
  locale: string;
  policy: AnalyticsPolicy;
}) {
  if (disabled || !trusted || !primary || prevented || !nativeControl) {
    return null;
  }
  return createAnalyticsEvent({
    name: "cta_click",
    params: { cta_id: cta, placement, app_locale: locale },
    source: "browser",
    policy,
  });
}
