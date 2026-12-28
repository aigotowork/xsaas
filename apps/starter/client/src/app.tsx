"use client";

import { useEffect, useState } from "react";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import { PRODUCT_MESSAGE_NAMESPACES } from "@xsaas/i18n/client-namespaces.ts";
import { getClientMessages } from "@xsaas/i18n/client-messages.ts";
import type { MessageTree } from "@xsaas/i18n/message-catalogs.ts";
import { ProductApp } from "@xsaas/saas-client/product-app.tsx";
import { ProductLoading } from "@xsaas/saas-client/runtime/product-session.tsx";
import { BrandMarkProvider, type BrandMarkGeometry } from "@xsaas/ui/assets/families/brand-mark.tsx";
import { LOGO_GRADIENT, LOGO_GRADIENT_ID, LOGO_PLANE_PATHS, LOGO_STROKE_WIDTH, LOGO_VIEW_BOX } from "@xsaas/app/config/constants/logo.ts";
import { StarterRoutes, ownsProductPath } from "./routes";

const brandGeometry: BrandMarkGeometry = { viewBox: LOGO_VIEW_BOX, gradientId: LOGO_GRADIENT_ID, paths: LOGO_PLANE_PATHS, strokeWidth: LOGO_STROKE_WIDTH, gradient: LOGO_GRADIENT };

export interface StarterClientAppProps {
  locale: Locale;
  basename?: string;
}

/** @aiPurpose Compose the starter product once for standalone Vite and its production host mount.
 * @aiUsage Pass the URL locale and optional locale-only basename; all business data loads through HTTP.
 * @aiBehavior Locale resources reload when locale changes; the host retains request admission and document metadata. */
export function StarterClientApp({ locale, basename }: StarterClientAppProps) {
  const [loaded, setLoaded] = useState<{ locale: Locale; messages: MessageTree }>();
  const [error, setError] = useState<Error>();
  useEffect(() => {
    let current = true;
    setError(undefined);
    void getClientMessages({ locale, namespaces: PRODUCT_MESSAGE_NAMESPACES }).then((messages) => {
      if (current) {
        setLoaded({ locale, messages });
      }
    }).catch((cause: unknown) => {
      if (current) {
        setError(cause instanceof Error ? cause : new Error("Message resources could not be loaded."));
      }
    });
    return () => { current = false; };
  }, [locale]);
  if (error) {
    throw error;
  }
  if (!loaded || loaded.locale !== locale) {
    return <ProductLoading />;
  }
  return <BrandMarkProvider geometry={brandGeometry}>
    <ProductApp locale={locale} basename={basename} messages={loaded.messages} ownsPath={ownsProductPath} routes={<StarterRoutes />} />
  </BrandMarkProvider>;
}
