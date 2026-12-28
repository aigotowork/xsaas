/** @aiPurpose Arrange billing history regions without owning billing data or state. */
import type { ReactNode } from "react";

/** @aiPurpose Lay out a workspace's summary, usage and commerce records. @aiUsage Parent supplies authorized content; this frame adds no data reads. */
export function HistoryLayout({ header, summary, children, commerce }: {
  header: ReactNode; summary: ReactNode; children: ReactNode; commerce: ReactNode;
}) {
  return <>
    {header}
    <div className="container mx-auto flex flex-col gap-8 px-5 py-8">
      {summary}
      {children}
      {commerce}
    </div>
  </>;
}
