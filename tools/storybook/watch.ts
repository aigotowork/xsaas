/** @aiPurpose Keep generated agent integration tsconfigs out of the shared Storybook watcher. */
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { ServerOptions } from "vite";

const projectRoot = fileURLToPath(new URL("../../", import.meta.url));

/** @aiPurpose Preserve native watcher options while excluding only generated integration copies. @aiUsage Apply in viteFinal so Storybook dev and addon Vitest share the same boundary. */
export function storybookWatchOptions({ watch, root = projectRoot }: { watch?: ServerOptions["watch"]; root?: string }): ServerOptions["watch"] {
  if (watch === null) {
    return null;
  }
  const ignored = watch?.ignored ?? [];
  // Vite invalidates every environment for any observed tsconfig, even outside its import graph.
  return {
    ...watch,
    ignored: [
      ...(Array.isArray(ignored) ? ignored : [ignored]),
      resolve(root, ".hcom/integrations"),
    ],
  };
}
