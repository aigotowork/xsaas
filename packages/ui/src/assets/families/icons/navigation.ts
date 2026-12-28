/** @aiPurpose Bind navigation icon roles to current sources without exposing vendor choices to consumers. */
import { ArrowRight, ArrowUpRight, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, ChevronsUpDown, ExternalLink, Home, Menu, MoreHorizontal, PanelLeft, PanelLeftClose, PanelLeftOpen } from "lucide-react";

import { lucideAsset } from "./source";

/** @aiPurpose Continue to the next step or destination.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const ContinueIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.navigation.continue", description: "Continue to the next step or destination",
  component: ArrowRight, source: "ArrowRight",
});

/** @aiPurpose Visit a related destination.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const VisitIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.navigation.visit", description: "Visit a related destination",
  component: ArrowUpRight, source: "ArrowUpRight",
});

/** @aiPurpose Expand a control or disclose choices.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const ExpandIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.navigation.expand", description: "Expand a control or disclose choices",
  component: ChevronDown, source: "ChevronDown",
});

/** @aiPurpose Navigate to the previous item.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const PreviousIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.navigation.previous", description: "Navigate to the previous item",
  component: ChevronLeft, source: "ChevronLeft",
});

/** @aiPurpose Navigate forward or disclose a nested item.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const NextIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.navigation.next", description: "Navigate forward or disclose a nested item",
  component: ChevronRight, source: "ChevronRight",
});

/** @aiPurpose Collapse an expanded control.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const CollapseIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.navigation.collapse", description: "Collapse an expanded control",
  component: ChevronUp, source: "ChevronUp",
});

/** @aiPurpose Choose from a switcher or sortable list.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const ChooseIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.navigation.choose", description: "Choose from a switcher or sortable list",
  component: ChevronsUpDown, source: "ChevronsUpDown",
});

/** @aiPurpose Open an external destination.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const ExternalDestinationIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.navigation.external-destination", description: "Open an external destination",
  component: ExternalLink, source: "ExternalLink",
});

/** @aiPurpose Return to the home destination.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const HomeIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.navigation.home", description: "Return to the home destination",
  component: Home, source: "Home",
});

/** @aiPurpose Open the primary navigation menu.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const MenuIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.navigation.menu", description: "Open the primary navigation menu",
  component: Menu, source: "Menu",
});

/** @aiPurpose Additional actions or omitted items.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const MoreActionsIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.navigation.more-actions", description: "Additional actions or omitted items",
  component: MoreHorizontal, source: "MoreHorizontal",
});

/** @aiPurpose Toggle the navigation sidebar.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const SidebarIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.navigation.sidebar", description: "Toggle the navigation sidebar",
  component: PanelLeft, source: "PanelLeft",
});

/** @aiPurpose Close the navigation sidebar.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const CloseSidebarIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.navigation.close-sidebar", description: "Close the navigation sidebar",
  component: PanelLeftClose, source: "PanelLeftClose",
});

/** @aiPurpose Open the navigation sidebar.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const OpenSidebarIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.navigation.open-sidebar", description: "Open the navigation sidebar",
  component: PanelLeftOpen, source: "PanelLeftOpen",
});
