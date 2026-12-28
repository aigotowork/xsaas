import {
  OG_IMAGE_CONTENT_TYPE,
  OG_IMAGE_SIZE,
} from "@xsaas/app/config/constants/og-image.ts"
import { SITE_NAME } from "@xsaas/app/config/constants.ts"
import type { OgImageRouteProps } from "@xsaas/saas-server/modules/seo/og/index.ts"

// Site-wide default inherited by every localized route without a deeper `opengraph-image.tsx`.
// Kept import-free beyond leaf constants and types: vinext static-imports metadata routes into the
// RSC route table, so anything reachable from here is evaluated on every cold isolate.
export const alt = SITE_NAME
export const size = OG_IMAGE_SIZE
export const contentType = OG_IMAGE_CONTENT_TYPE

export default async function Image({ params }: OgImageRouteProps) {
  const { locale } = await params

  return (await import("@xsaas/saas-server/modules/seo/og/index.ts")).renderTranslatedOgImage({
    locale,
    namespace: "Landing.meta",
  })
}
