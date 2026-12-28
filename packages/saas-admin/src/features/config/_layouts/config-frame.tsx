/** @aiPurpose Contain the configuration console within the existing administration shell. */

import type { ReactNode } from "react";

/** @aiPurpose Contain configuration sections beneath the shared page header. @aiUsage Supply the Ant Design workspace; AdminPage owns outer spacing. */
export function ConfigFrame({ children }: { children: ReactNode }) {
  return <div className="min-w-0">{children}</div>;
}
