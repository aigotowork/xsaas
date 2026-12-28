import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

/** The native wizard build and analysis read the same snapshot-owned HTML input. */
export function wizardBuildInputs() {
  const html = fileURLToPath(new URL("./frontend/index.html", import.meta.url));
  return { root: dirname(html), html };
}
