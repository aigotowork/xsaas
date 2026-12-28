import { Link } from "@xsaas/saas-vinext/i18n/navigation.ts"
import type { ComponentProps } from "react"

interface BlogBackLinkProps {
  href: ComponentProps<typeof Link>["href"]
  label: string
}

export function BlogBackLink({ href, label }: BlogBackLinkProps) {
  return (
    <Link
      href={href}
      className="inline-flex items-center font-mono text-xs uppercase tracking-widest text-muted-foreground transition-colors hover:text-edge"
    >
      {label}
    </Link>
  )
}
