import { CONFIG_VARIABLE_DEFINITIONS } from "@xsaas/app/config/definitions.ts";

const BUILD_VARIABLES = new Set(CONFIG_VARIABLE_DEFINITIONS
  .filter((definition) => definition.activation === "build" && !definition.sensitive
    && definition.destinations.includes("github-variable"))
  .map((definition) => definition.name));

/** One admission policy for public CI projection and fixed candidate build inputs. */
export function publicBuildVariables(variables) {
  return Object.fromEntries(Object.entries(variables)
    .filter(([name, value]) => typeof value === "string" && (/^NEXT_PUBLIC_[A-Z0-9_]+$/.test(name) || BUILD_VARIABLES.has(name)))
    .sort(([left], [right]) => left.localeCompare(right)));
}
