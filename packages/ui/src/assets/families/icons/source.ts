/** @aiPurpose Register the current Lucide family behind purpose names and traceable source metadata. */
import type { LucideIcon } from "lucide-react";

import { semanticVector } from "../../vectors/index";

/** @aiPurpose Bind an authored semantic role to an existing named Lucide source.
 * @aiUsage Resource families own this binding; consumers import their semantic component. */
export function lucideAsset({ name, description, component, source }: {
  name: string; description: string; component: LucideIcon; source: string;
}) {
  return semanticVector({
    name, description, kind: "vector", fallbackStyle: "default",
    variants: { default: { common: { kind: "vector", id: `lucide.${source.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase()}`,
      origin: `lucide-react/${source}`, license: "ISC", component } } },
  });
}
