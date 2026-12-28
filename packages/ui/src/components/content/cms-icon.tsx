import { useId } from "react";

import { prefixIconIds } from "@xsaas/ui/lib/icon-id-namespace.ts";
import { cn } from "@xsaas/ui/lib/utils.ts";
interface CmsIconBody { markup: string }

/**
 * Whether `color` changes what this icon draws.
 *
 * A document only follows the CSS `color` property where it paints with `currentColor`; one that
 * names its own paint — most uploaded brand marks — ignores it. The colour control reads this to
 * decide whether it may offer a colour at all, so the offer can never outrun the renderer.
 */
/** @aiPurpose Determine whether the icon supports caller-supplied text color.
 * @aiUsage Use the same predicate for the renderer color control and its explanation. */
export function iconFollowsCurrentColor(icon: CmsIconBody): boolean {
  return icon.markup.toLowerCase().includes("currentcolor");
}

/** @aiPurpose Expose catalog keys matching the canonical icon color predicate.
 * @aiUsage Choose the key with iconFollowsCurrentColor in the consuming feature. */
export const ICON_COLOR_HELP = {
  recolorable:
    "iconColorHelp.recolorable",
  selfPainted:
    "iconColorHelp.selfPainted",
} as const;

/**
 * Renders a pinned icon by inlining its `<svg>` document verbatim.
 *
 * The document is inlined rather than rebuilt, so an uploaded file keeps its own root attributes —
 * `viewBox` origin, `preserveAspectRatio`, `overflow`, whatever its author wrote. That means the
 * element carries its own `width`/`height`, so the span sizes it from the outside: a CSS rule beats
 * a presentation attribute, and `size-full` on the child is what makes `className` work here.
 *
 * `markup` reaches `dangerouslySetInnerHTML` only because `sanitizeIconMarkup` accepted it on the
 * server, which is the one writer of the column this reads.
 *
 * `color` sets the CSS `color` property, which is what a `currentColor` inside the document
 * resolves against. A document that names its own paint ignores it, which is the point: an
 * uploaded brand mark keeps its colours. Pass nothing to keep inheriting.
 */
/** @aiPurpose Render sanitized pinned SVG artwork with isolated document IDs.
 * @aiUsage Supply markup accepted by the canonical server sanitizer; color affects currentColor artwork only. */
export function CmsIcon({
  icon,
  className,
  color,
}: {
  icon: CmsIconBody;
  className?: string;
  color?: string | null;
}) {
  // Two copies of one icon share ids, and a `url(#id)` resolves to the first copy on the page. When
  // that copy is hidden (the desktop sidebar on a phone), the visible one loses its gradient.
  const namespace = useId();

  return (
    <span
      className={cn("inline-flex shrink-0 [&>svg]:size-full", className)}
      style={color ? { color } : undefined}
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: prefixIconIds({ markup: icon.markup, namespace }) }}
    />
  );
}
