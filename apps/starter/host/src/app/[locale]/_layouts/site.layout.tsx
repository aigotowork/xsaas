/** @aiPurpose Arrange the site navigation, single main landmark and optional footer. */
import type { ReactNode } from "react";

/** @aiPurpose Define the shared public-site regions. @aiUsage Supply navigation and footer from SiteShell; nested page layouts must not introduce another main landmark. */
export function SiteLayout({ navigation, footer, children }: SiteLayoutProps) {
  return (
    <div className="min-h-screen flex flex-col">
      {navigation}
      <main className="flex-1">{children}</main>
      {footer}
    </div>
  );
}

interface SiteLayoutProps {
  navigation: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
}
