import { OG_IMAGE_CONTENT_TYPE, OG_IMAGE_SIZE } from "@xsaas/app/config/constants/og-image.ts"
import type { OgImageRouteProps } from "@xsaas/saas-server/modules/seo/og/index.ts"

// Ancestor of `docs/api`, `docs/authentication`, `docs/mcp` and `docs/[[...slug]]` — each overrides
// this with its own card; this one answers for any docs route that does not.
export const alt = "Documentation"
export const size = OG_IMAGE_SIZE
export const contentType = OG_IMAGE_CONTENT_TYPE

export default async function Image({ params }: OgImageRouteProps) {
  const { locale } = await params

  return (await import("@xsaas/saas-server/modules/seo/og/index.ts")).renderTranslatedOgImage({
    locale,
    namespace: "Client.Docs.meta",
    eyebrow: "docs",
  })
}
