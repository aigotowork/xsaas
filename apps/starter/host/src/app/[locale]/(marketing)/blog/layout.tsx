import type { ReactNode } from "react"

import { ClientMessagesProvider } from "@xsaas/app/host/src/app/[locale]/_components/runtime/client-messages-provider.tsx"
import { CLIENT_MESSAGE_SCOPES } from "@xsaas/i18n/client-namespaces.ts"
import type { Locale } from "@xsaas/app/config/i18n/config.ts"

interface BlogLayoutProps {
  children: ReactNode
  params: Promise<{ locale: Locale }>
}

export default function BlogLayout({ children, params }: BlogLayoutProps) {
  return (
    <ClientMessagesProvider params={params} namespaces={CLIENT_MESSAGE_SCOPES.blog.namespaces}>
      <div className="px-4 md:px-6 lg:px-8">{children}</div>
    </ClientMessagesProvider>
  )
}
