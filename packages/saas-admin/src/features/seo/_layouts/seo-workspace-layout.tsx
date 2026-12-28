/** @aiPurpose Arrange SEO resource context and investigation content below the shared page header. */
import type { ReactNode } from "react";

/** @aiPurpose Keep external resource context separate from task actions. @aiUsage Compose inside AdminPage; supply resource shortcuts and the current SEO block. */
export function SeoWorkspaceLayout({ resources, children }: SeoWorkspaceLayoutProps) {
  return <div className="flex min-w-0 flex-col gap-6">{resources}{children}</div>;
}

interface SeoWorkspaceLayoutProps {
  resources: ReactNode;
  children: ReactNode;
}
