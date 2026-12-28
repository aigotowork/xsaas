/** @aiPurpose Bind actions icon roles to current sources without exposing vendor choices to consumers. */
import { ArrowDown, ArrowUp, Ban, Check, CloudUpload, Copy, Download, Forward, LinkIcon, LogOut, Minimize2, Minus, Pin, Plus, RefreshCw, RotateCcw, RotateCw, Save, Search, Star, Trash2, TrashIcon, WandSparkles, X } from "lucide-react";

import { lucideAsset } from "./source";

/** @aiPurpose Move an item down in an ordered collection.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const MoveDownIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.action.move-down", description: "Move an item down in an ordered collection",
  component: ArrowDown, source: "ArrowDown",
});

/** @aiPurpose Move an item up in an ordered collection.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const MoveUpIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.action.move-up", description: "Move an item up in an ordered collection",
  component: ArrowUp, source: "ArrowUp",
});

/** @aiPurpose Block or disable an operation.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const BlockIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.action.block", description: "Block or disable an operation",
  component: Ban, source: "Ban",
});

/** @aiPurpose Confirm a choice or indicate selection.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const ConfirmIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.action.confirm", description: "Confirm a choice or indicate selection",
  component: Check, source: "Check",
});

/** @aiPurpose Upload media or files.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const UploadIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.action.upload", description: "Upload media or files",
  component: CloudUpload, source: "CloudUpload",
});

/** @aiPurpose Copy content to the clipboard.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const CopyIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.action.copy", description: "Copy content to the clipboard",
  component: Copy, source: "Copy",
});

/** @aiPurpose Download a file or exported result.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const DownloadIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.action.download", description: "Download a file or exported result",
  component: Download, source: "Download",
});

/** @aiPurpose Forward an item to another destination.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const ForwardIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.action.forward", description: "Forward an item to another destination",
  component: Forward, source: "Forward",
});

/** @aiPurpose An anchor or shareable section link.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const CopyAnchorIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.action.copy-anchor", description: "An anchor or shareable section link",
  component: LinkIcon, source: "LinkIcon",
});

/** @aiPurpose Sign out of the active session.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const SignOutIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.action.sign-out", description: "Sign out of the active session",
  component: LogOut, source: "LogOut",
});

/** @aiPurpose Fit a canvas or reduce its extent.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const FitCanvasIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.action.fit-canvas", description: "Fit a canvas or reduce its extent",
  component: Minimize2, source: "Minimize2",
});

/** @aiPurpose Remove an item or decrease a quantity.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const RemoveIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.action.remove", description: "Remove an item or decrease a quantity",
  component: Minus, source: "Minus",
});

/** @aiPurpose Pin a record or canvas position.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const PinIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.action.pin", description: "Pin a record or canvas position",
  component: Pin, source: "Pin",
});

/** @aiPurpose Create or add an item.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const AddIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.action.add", description: "Create or add an item",
  component: Plus, source: "Plus",
});

/** @aiPurpose Refresh data or synchronize resources.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const RefreshIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.action.refresh", description: "Refresh data or synchronize resources",
  component: RefreshCw, source: "RefreshCw",
});

/** @aiPurpose Undo or retry a previous change.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const UndoIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.action.undo", description: "Undo or retry a previous change",
  component: RotateCcw, source: "RotateCcw",
});

/** @aiPurpose Retry a failed operation.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const RetryIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.action.retry", description: "Retry a failed operation",
  component: RotateCw, source: "RotateCw",
});

/** @aiPurpose Save the current changes.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const SaveIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.action.save", description: "Save the current changes",
  component: Save, source: "Save",
});

/** @aiPurpose Search or filter content.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const SearchIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.action.search", description: "Search or filter content",
  component: Search, source: "Search",
});

/** @aiPurpose Favorite or endorse a resource.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const FavoriteIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.action.favorite", description: "Favorite or endorse a resource",
  component: Star, source: "Star",
});

/** @aiPurpose Delete a record or resource.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const DeleteIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.action.delete", description: "Delete a record or resource",
  component: Trash2, source: "Trash2",
});

/** @aiPurpose Discard an item or draft.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const DiscardIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.action.discard", description: "Discard an item or draft",
  component: TrashIcon, source: "TrashIcon",
});

/** @aiPurpose Generate or transform content.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const GenerateIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.action.generate", description: "Generate or transform content",
  component: WandSparkles, source: "WandSparkles",
});

/** @aiPurpose Close or cancel a control.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const CloseIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.action.close", description: "Close or cancel a control",
  component: X, source: "X",
});
