
import { ogImageMessages } from "@xsaas/app/generated/i18n/messages.ts";
import "server-only"

import type { ImageResponse } from "next/og"

import type { Locale } from "@xsaas/app/config/i18n/config.ts"
import { getStaticMetadata, type StaticMetadataNamespace, getMessages } from "@xsaas/i18n/translator.ts"

import { renderOgImage } from "./og-image"
import type { OgEyebrowKey } from "./types"

// Only namespaces that carry both rows this helper reads. Nothing validates a message key at
// runtime — a namespace without them printed the literal path "Client.Docs.meta.title" onto the
// card — so the catalog itself decides which namespaces are a legal argument here.
type MetaNamespace = StaticMetadataNamespace

// Renders the card from a page's existing `*.meta` catalog rows, so the OpenGraph image and the
// `<title>`/`<meta name="description">` of that page can never drift apart.
export async function renderTranslatedOgImage({
  locale,
  namespace,
  eyebrow,
  meta,
  cacheTags,
}: {
  locale: Locale
  // Namespace holding the page's own meta copy, e.g. "Legal.Privacy.meta".
  namespace: MetaNamespace
  eyebrow?: OgEyebrowKey
  meta?: string
  cacheTags?: readonly string[]
}): Promise<ImageResponse> {
  const [metadata, tEyebrow] = await Promise.all([
    getStaticMetadata({ locale, namespace }),
    eyebrow ? getMessages({ locale, module: ogImageMessages }) : undefined,
  ])

  return renderOgImage({
    title: metadata.title,
    description: metadata.description,
    eyebrow: tEyebrow && eyebrow ? tEyebrow.format(eyebrow) : undefined,
    meta,
    cacheTags,
  })
}

// Card for a title that is already resolved (CMS entries, dynamic routes) but still wants a
// localized section kicker.
export async function renderOgImageWithLocalizedEyebrow({
  locale,
  eyebrow,
  ...rest
}: {
  locale: Locale
  eyebrow: OgEyebrowKey
  title: string
  description?: string
  meta?: string
  cacheTags?: readonly string[]
}): Promise<ImageResponse> {
  const tEyebrow = await getMessages({ locale, module: ogImageMessages })

  return renderOgImage({ ...rest, eyebrow: tEyebrow.format(eyebrow) })
}
