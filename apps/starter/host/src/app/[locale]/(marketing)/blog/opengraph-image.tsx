import { OG_IMAGE_CONTENT_TYPE, OG_IMAGE_SIZE } from "@xsaas/app/config/constants/og-image.ts"
import type { OgImageRouteProps } from "@xsaas/saas-server/modules/seo/og/index.ts"

// Thin by contract: vinext static-imports metadata routes into the RSC route table, so anything
// reachable from here without `await import()` is evaluated on every cold isolate.
export const alt = "Blog"
export const size = OG_IMAGE_SIZE
export const contentType = OG_IMAGE_CONTENT_TYPE

export default async function Image({ params }: OgImageRouteProps) {
  const { locale } = await params;
  const [{ renderBlogOgImage }, { createApplicationBlogReader }, { createApplicationSeoPageService }] = await Promise.all([
    import("@xsaas/saas-server/modules/seo/og/index.ts"),
    import("@xsaas/saas-server/composition/content/blog.ts"),
    import("@xsaas/saas-server/composition/seo/index.ts"),
  ]);
  return renderBlogOgImage({ blog: createApplicationBlogReader(), seo: createApplicationSeoPageService(), locale, kind: "blog" });
}
