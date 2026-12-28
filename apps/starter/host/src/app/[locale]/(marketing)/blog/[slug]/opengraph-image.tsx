import { OG_IMAGE_CONTENT_TYPE, OG_IMAGE_SIZE } from "@xsaas/app/config/constants/og-image.ts"
import type { OgImageRouteProps } from "@xsaas/saas-server/modules/seo/og/index.ts"

// Only reached when the post has no featured image: the page's `generateMetadata` sets
// `openGraph.images` whenever one exists, and vinext drops the file-convention route for any
// segment whose metadata already declares an `images` key.
export const alt = "Blog post"
export const size = OG_IMAGE_SIZE
export const contentType = OG_IMAGE_CONTENT_TYPE

export default async function Image({ params }: OgImageRouteProps<{ slug: string }>) {
  const { locale, slug } = await params;
  const [{ renderBlogOgImage }, { createApplicationBlogReader }, { createApplicationSeoPageService }] = await Promise.all([
    import("@xsaas/saas-server/modules/seo/og/index.ts"),
    import("@xsaas/saas-server/composition/content/blog.ts"),
    import("@xsaas/saas-server/composition/seo/index.ts"),
  ]);
  return renderBlogOgImage({ blog: createApplicationBlogReader(), seo: createApplicationSeoPageService(), locale, kind: "post", value: slug });
}
