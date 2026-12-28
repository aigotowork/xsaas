/** @aiPurpose Register fixed organization identities independently of application client-selection logic. */
// The vendor barrel evaluates the entire icon catalogue during development SSR.
import SiClaude from "@icons-pack/react-simple-icons/icons/SiClaude";
import SiCursor from "@icons-pack/react-simple-icons/icons/SiCursor";
import SiGithubcopilot from "@icons-pack/react-simple-icons/icons/SiGithubcopilot";
import SiGooglegemini from "@icons-pack/react-simple-icons/icons/SiGooglegemini";
import SiGithub from "@icons-pack/react-simple-icons/icons/SiGithub";
import type { ComponentType, SVGProps } from "react";

import { semanticVector } from "../../vectors/index";
import { GoogleMark } from "./google";
import { OpenAiMark, GrokMark, OpencodeMark } from "./agent-marks";

/** @aiPurpose Identify the Google sign-in provider with its existing multicolor artwork.
 * @aiUsage Keep the localized sign-in label on the containing link. */
export const GoogleLoginMark = /* @__PURE__ */ identityMark({ name: "google-login", component: GoogleMark, origin: "Existing src/icons/google.tsx artwork" });
/** @aiPurpose Identify the GitHub repository destination with its existing monochrome mark.
 * @aiUsage Keep the repository or action name on the containing link or button. */
export const GithubBrandMark = /* @__PURE__ */ identityMark({ name: "github", component: SiGithub, origin: "@icons-pack/react-simple-icons/icons/SiGithub" });
/** @aiPurpose Identify the Claude client family.
 * @aiUsage Use with the contextual client name; do not substitute another organization when theming. */
export const ClaudeBrandMark = /* @__PURE__ */ identityMark({ name: "claude", component: SiClaude, origin: "@icons-pack/react-simple-icons/icons/SiClaude" });
/** @aiPurpose Identify the Cursor client.
 * @aiUsage Use with the contextual client name. */
export const CursorBrandMark = /* @__PURE__ */ identityMark({ name: "cursor", component: SiCursor, origin: "@icons-pack/react-simple-icons/icons/SiCursor" });
/** @aiPurpose Identify the Copilot client.
 * @aiUsage Use with the contextual client name. */
export const CopilotBrandMark = /* @__PURE__ */ identityMark({ name: "copilot", component: SiGithubcopilot, origin: "@icons-pack/react-simple-icons/icons/SiGithubcopilot" });
/** @aiPurpose Identify the Gemini client family.
 * @aiUsage Use with the contextual client name. */
export const GeminiBrandMark = /* @__PURE__ */ identityMark({ name: "gemini", component: SiGooglegemini, origin: "@icons-pack/react-simple-icons/icons/SiGooglegemini" });
/** @aiPurpose Identify OpenAI clients with existing monochrome artwork.
 * @aiUsage Use with the contextual client name. */
export const OpenAiBrandMark = /* @__PURE__ */ identityMark({ name: "openai", component: OpenAiMark, origin: "homarr-labs/dashboard-icons, retained existing trace", license: "Apache-2.0 (recorded by existing source)" });
/** @aiPurpose Identify the Grok client with existing monochrome artwork.
 * @aiUsage Use with the contextual client name. */
export const GrokBrandMark = /* @__PURE__ */ identityMark({ name: "grok", component: GrokMark, origin: "homarr-labs/dashboard-icons, retained existing trace", license: "Apache-2.0 (recorded by existing source)" });
/** @aiPurpose Identify the opencode client while retaining its non-square viewBox.
 * @aiUsage Use with the contextual client name. */
export const OpencodeBrandMark = /* @__PURE__ */ identityMark({ name: "opencode", component: OpencodeMark, origin: "homarr-labs/dashboard-icons, retained existing trace", license: "Apache-2.0 (recorded by existing source)" });

function identityMark({ name, component, origin, license }: {
 name: string; component: ComponentType<SVGProps<SVGSVGElement>>; origin: string; license?: string;
}) {
 return semanticVector({
  name: `identity.${name}`, description: `Fixed ${name} identity; appearance must not change the represented organization`,
  kind: "vector", fallbackStyle: "default", variants: { default: { common: {
   kind: "vector", id: `identity.${name}`, component, origin, ...(license ? { license } : {}),
  } } },
 });
}
