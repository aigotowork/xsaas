/** @aiPurpose Own authored decorative artwork independently of landing page composition. */
import type { SVGProps } from "react";
import { semanticVector } from "../vectors/index";

function HeadlineAccentSource(props: SVGProps<SVGSVGElement>) {
 return (
<svg
                aria-hidden
                viewBox="0 0 200 14"
                {...props}
                preserveAspectRatio="none"
              >
                <path
                  d="M2 10 C 50 4, 150 4, 198 9"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="3"
                  strokeLinecap="round"
                />
              </svg>
 );
}

/** @aiPurpose Emphasize a headline fragment using the existing authored underline.
 * @aiUsage Keep it decorative and apply placement classes at the consuming headline. */
export const HeadlineAccent = /* @__PURE__ */ semanticVector({
 name: "decoration.headline-accent", description: "Decorative emphasis below a headline fragment", kind: "vector", fallbackStyle: "default",
 variants: { default: { common: { kind: "vector", id: "decoration.headline-accent", origin: "Existing landing Hero underline", component: HeadlineAccentSource } } },
});
