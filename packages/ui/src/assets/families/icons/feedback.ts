/** @aiPurpose Bind feedback icon roles to current sources without exposing vendor choices to consumers. */
import { AlertTriangle, BadgeCheck, Circle, CircleAlert, CircleCheck, CircleHelp, ClipboardCheck, Loader2, LoaderCircle, ShieldCheck, ShieldQuestion } from "lucide-react";

import { lucideAsset } from "./source";

/** @aiPurpose A warning requiring attention.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const WarningIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.feedback.warning", description: "A warning requiring attention",
  component: AlertTriangle, source: "AlertTriangle",
});

/** @aiPurpose A verified or approved identity.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const VerifiedIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.feedback.verified", description: "A verified or approved identity",
  component: BadgeCheck, source: "BadgeCheck",
});

/** @aiPurpose A radio option or unselected status marker.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const OptionIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.feedback.option", description: "A radio option or unselected status marker",
  component: Circle, source: "Circle",
});

/** @aiPurpose An error or destructive outcome.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const ErrorIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.feedback.error", description: "An error or destructive outcome",
  component: CircleAlert, source: "CircleAlert",
});

/** @aiPurpose A completed or successful outcome.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const CompleteIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.feedback.complete", description: "A completed or successful outcome",
  component: CircleCheck, source: "CircleCheck",
});

/** @aiPurpose Contextual help and explanation.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const HelpIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.feedback.help", description: "Contextual help and explanation",
  component: CircleHelp, source: "CircleHelp",
});

/** @aiPurpose A copied or checked clipboard outcome.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const CopiedIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.feedback.copied", description: "A copied or checked clipboard outcome",
  component: ClipboardCheck, source: "ClipboardCheck",
});

/** @aiPurpose An operation is in progress.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const LoadingIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.feedback.loading", description: "An operation is in progress",
  component: Loader2, source: "Loader2",
});

/** @aiPurpose A pending or loading state.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const PendingIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.feedback.pending", description: "A pending or loading state",
  component: LoaderCircle, source: "LoaderCircle",
});

/** @aiPurpose A trusted or protected state.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const TrustedIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.feedback.trusted", description: "A trusted or protected state",
  component: ShieldCheck, source: "ShieldCheck",
});

/** @aiPurpose An access or permission question.
 * @aiUsage Render with contextual SVG accessibility props; read .asset for source and theme metadata. */
export const PermissionPromptIcon = /* @__PURE__ */ lucideAsset({
  name: "icon.feedback.permission-prompt", description: "An access or permission question",
  component: ShieldQuestion, source: "ShieldQuestion",
});
