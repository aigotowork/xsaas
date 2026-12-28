/** @aiPurpose Own DOM-oriented callout symbols without forcing React into static content output. */
import CircleAlert from "@lucide/icons/icons/circle-alert";
import CircleCheck from "@lucide/icons/icons/circle-check";
import Info from "@lucide/icons/icons/info";
import TriangleAlert from "@lucide/icons/icons/triangle-alert";
import { buildLucideIconNode } from "@lucide/icons/build";

const calloutSources = { default: Info, info: Info, success: CircleCheck, warning: TriangleAlert, destructive: CircleAlert };

/** @aiPurpose Build the existing semantic callout symbol for HTML or React DOM-spec adapters.
 * @aiUsage Select by callout meaning; the containing alert supplies the text and accessible role. */
export function calloutIconNode({ variant }: { variant: keyof typeof calloutSources }) {
 return buildLucideIconNode(calloutSources[variant], { className: "size-4", attributes: { "aria-hidden": "true" } });
}
