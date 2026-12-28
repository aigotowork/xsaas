"use client";

import dynamic from "next/dynamic";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import type { MessageTree } from "@xsaas/i18n/message-catalogs.ts";

const Preview = dynamic(() => import("@xsaas/app/client/src/preview.tsx").then((module) => module.ExamplePublicationPreview), { ssr: false });

export function PublicationPreview(props: { locale: Locale; messages: MessageTree }) {
  return <Preview {...props} />;
}
