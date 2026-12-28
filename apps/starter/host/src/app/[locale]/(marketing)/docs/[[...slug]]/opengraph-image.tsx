import { OG_IMAGE_CONTENT_TYPE, OG_IMAGE_SIZE } from "@xsaas/app/config/constants/og-image.ts"
import type { OgImageRouteProps } from "@xsaas/saas-server/modules/seo/og/index.ts"

export const alt = "Documentation"
export const size = OG_IMAGE_SIZE
export const contentType = OG_IMAGE_CONTENT_TYPE

export default async function Image({ params }: OgImageRouteProps<{ slug?: string[] }>) {
  const { locale, slug } = await params

  const [{ renderDocsOgImage }, { createApplicationDocsReader }, { createApplicationSeoPageService }] = await Promise.all([
    import("@xsaas/saas-server/modules/seo/og/index.ts"),
    import("@xsaas/saas-server/composition/content/index.ts"),
    import("@xsaas/saas-server/composition/seo/index.ts"),
  ]);
  return renderDocsOgImage({ docs: createApplicationDocsReader(), seo: createApplicationSeoPageService(),
    locale,
    slugParts: slug,
  })
}
