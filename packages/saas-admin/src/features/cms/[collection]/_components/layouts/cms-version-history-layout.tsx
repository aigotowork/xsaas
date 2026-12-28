/** @aiPurpose Arrange version selection and comparison with a single responsive drawer scroll area. */
import type { ReactNode } from "react";
import "./cms-authoring.tokens.scss";

/** @aiPurpose Keep version selection adjacent to its comparison. @aiUsage Supply saved snapshots and the selected version detail within the history drawer. */
export function CmsVersionHistoryLayout({ versions, children }: { versions: ReactNode; children: ReactNode }) {
  return (
    <div className="cms-version-history-layout grid min-w-0 grid-cols-1 items-start gap-6">
      <div className="min-w-0">{versions}</div>
      <div className="flex min-w-0 flex-col gap-6">{children}</div>
    </div>
  );
}
