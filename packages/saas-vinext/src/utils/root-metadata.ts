
import { landingmetaMessages } from "@xsaas/app/generated/i18n/messages.ts";
import "server-only";

import type { Metadata } from "next";

import { SEO_INDEXING_ENABLED } from "@xsaas/app/config/seo.ts";
import { SITE_NAME, SITE_URL } from "@xsaas/app/config/constants.ts";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";

// Site-wide metadata defaults for the root layout `app/[locale]/layout.tsx`.
//
// Uses `getTranslator` rather than `@/i18n/server`: the request-scoped API reads `headers()`, which
// marks the render dynamic — the exact thing taking the locale from the URL segment exists to avoid.
export async function buildRootMetadata(locale: Locale): Promise<Metadata> {
  const t = await getMessages({ locale, module: landingmetaMessages });
  const description = t.description();

  return {
    title: {
      default: SITE_NAME,
      template: `%s - ${SITE_NAME}`,
    },
    description,
    metadataBase: new URL(SITE_URL),
    authors: [{ name: SITE_NAME }],
    creator: SITE_NAME,
    twitter: {
      card: "summary_large_image",
      title: SITE_NAME,
      description,
    },
    robots: {
      index: SEO_INDEXING_ENABLED,
      follow: true,
      googleBot: {
        index: SEO_INDEXING_ENABLED,
        follow: true,
        "max-video-preview": -1,
        "max-image-preview": "large",
        "max-snippet": -1,
      },
    },
  };
}
