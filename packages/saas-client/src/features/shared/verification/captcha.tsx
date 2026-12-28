'use client'

import { lazy, Suspense } from "react";
import type { ComponentProps } from "react";
import { FormMessage } from "@xsaas/ui/components/forms/form.tsx";
import { usePublicAuthFeatureState } from "@xsaas/saas-client/runtime/state/public-config.ts";
import { useLocale } from "@xsaas/i18n/client.ts";

const Turnstile = lazy(() => import('@marsidev/react-turnstile').then(mod => ({ default: mod.Turnstile })))

type Props = Omit<ComponentProps<typeof Turnstile>, 'siteKey'> & {
  validationError?: string
}

/** @aiPurpose Request a native Turnstile token when public configuration enables captcha.
 * @aiUsage Pass the form token callback; the lazy widget loads only in the browser. */
export const Captcha = ({
  validationError,
  ...props
}: Props) => {
  const locale = useLocale();
  const { isTurnstileEnabled, turnstileSiteKey } = usePublicAuthFeatureState();

  if (!isTurnstileEnabled || !turnstileSiteKey) {
    return null;
  }

  return (
    <>
      <Suspense fallback={null}><Turnstile
        options={{
          size: 'flexible',
          language: locale,
        }}
        {...props}
        siteKey={turnstileSiteKey}
      /></Suspense>

      {validationError && (
        <FormMessage className="mt-2">
          {validationError}
        </FormMessage>
      )}
    </>
  );
}
