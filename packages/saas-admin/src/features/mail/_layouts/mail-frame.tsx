/** @aiPurpose Arrange mail collection navigation, filters and business content below AdminPage. */
import type { ReactNode } from "react";

/** @aiPurpose Keep collection navigation separate from query controls. @aiUsage Supply optional navigation and filter slots; AdminPage owns the page header and outer spacing. */
export function MailFrame({ navigation, filters, children }: { navigation?: ReactNode; filters?: ReactNode; children: ReactNode }) {
  return <div className="flex min-w-0 flex-col gap-6">
    {navigation}
    {filters}
    {children}
  </div>;
}
