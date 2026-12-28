/** @aiPurpose Own the resource directory regions and responsive containment. */
import type { ReactNode } from "react";
import "./resources-frame.tokens.scss";

/** @aiPurpose Arrange directory context, URL filters and resource results. @aiUsage Supply presentation regions from the resource workspace inside the administration shell. */
export function ResourcesFrame({ header, filters, children }: ResourcesFrameProps) {
  return (
    <div className="resources-workspace min-w-0 space-y-5">
      <div className="flex min-w-0 items-start gap-3">
        <div className="min-w-0 flex-1">{filters}</div>
        {header}
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

interface ResourcesFrameProps {
  header: ReactNode;
  filters: ReactNode;
  children: ReactNode;
}
