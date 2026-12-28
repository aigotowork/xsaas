/** @aiPurpose Arrange CMS authoring, language context and publishing through local content slots. */
import type { ReactNode } from "react";
import "./cms-authoring.tokens.scss";

/** @aiPurpose Preserve writing and publishing regions across responsive widths. @aiUsage Supply contextual feedback, the writing canvas and publishing controls as slots. */
export function CmsEditorLayout({ context, publishing, children }: CmsEditorLayoutProps) {
  return (
    <div className="flex min-w-0 flex-col gap-6">
      <div className="flex min-w-0 flex-col gap-4">{context}</div>
      <div className="cms-editor-layout grid min-w-0 grid-cols-1 items-start gap-6">
        <div className="flex min-w-0 flex-col gap-6">{children}</div>
        <aside className="flex min-w-0 flex-col gap-6">{publishing}</aside>
      </div>
    </div>
  );
}

interface CmsEditorLayoutProps {
  context?: ReactNode;
  publishing: ReactNode;
  children: ReactNode;
}
