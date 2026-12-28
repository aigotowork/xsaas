/** @aiPurpose Define responsive navigation workbench regions without owning domain state. */
import type { ReactNode } from "react";
import "./cms-navigation-layout.scss";

/** @aiPurpose Compose toolbar, feedback, tree, node panel and dialogs. @aiUsage Supply domain Blocks; the tree and panel stack in reading order on narrow screens. */
export function CmsNavigationLayout({ toolbar, feedback, tree, panel, dialogs }: CmsNavigationLayoutProps) {
  return <div className="cms-navigation-workbench">
    {toolbar}
    {feedback}
    <div className="cms-navigation-regions">
      <div className="cms-navigation-tree-region">{tree}</div>
      <div className="cms-navigation-panel-region">{panel}</div>
    </div>
    {dialogs}
  </div>;
}

interface CmsNavigationLayoutProps {
  toolbar: ReactNode;
  feedback: ReactNode;
  tree: ReactNode;
  panel: ReactNode;
  dialogs: ReactNode;
}
