import { DocumentIcon as FileText, ContentHierarchyIcon as FolderTree } from "@xsaas/ui/assets/families/icons/subjects.ts";

import { CmsIcon } from "@xsaas/ui/components/content/cms-icon.tsx";
import { cn } from "@xsaas/ui/lib/utils.ts";
import type { ComponentProps } from "react";
type CmsNavigationNodeType = "page" | "group";

/** @aiPurpose Own fallback page/group icon tints across navigation surfaces.
 * @aiUsage Consume through CmsNavigationNodeIcon so previews and public navigation share one rule. */
export const CMS_NAVIGATION_TYPE_ICON_CLASS: Record<CmsNavigationNodeType, string> = {
  page: "text-blue-500",
  group: "text-amber-500",
};

interface CmsNavigationNodeIconProps {
  /** Markup of the admin-chosen icon; null or undefined falls back to the node-type icon. */
  iconBody: ComponentProps<typeof CmsIcon>["icon"] | null | undefined;
  nodeType: CmsNavigationNodeType;
  /** Admin-chosen colour; null keeps the type tint. Applies to the fallback too. */
  iconColor: string | null | undefined;
  className?: string;
}

// The one ladder every navigation surface draws: the chosen icon wins, otherwise the node type
// speaks for itself. Callers pass sizing only — the colour rule lives here.
/** @aiPurpose Render the chosen navigation icon or its canonical node-type fallback.
 * @aiUsage Supply sanitized icon markup or a page/group node type; callers choose size only. */
export function CmsNavigationNodeIcon({
  iconBody,
  nodeType,
  iconColor,
  className,
}: CmsNavigationNodeIconProps) {
  if (iconBody) {
    return <CmsIcon icon={iconBody} className={className} color={iconColor} />;
  }

  const Icon = nodeType === "page" ? FileText : FolderTree;

  return (
    <Icon
      className={cn(CMS_NAVIGATION_TYPE_ICON_CLASS[nodeType], className)}
      style={iconColor ? { color: iconColor } : undefined}
    />
  );
}
