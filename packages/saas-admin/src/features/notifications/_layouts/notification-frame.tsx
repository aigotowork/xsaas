/** @aiPurpose Arrange notification business blocks below the shared administration page header. */
import type { ReactNode } from "react";

/** @aiPurpose Keep compose, history and detail spacing consistent. @aiUsage Supply business content; AdminPage owns the title and outer spacing. */
export function NotificationFrame({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-6">{children}</div>
  );
}
