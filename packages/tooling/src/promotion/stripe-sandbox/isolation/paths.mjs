/** @aiPurpose Share the runner and generated fixture's canonical temporary-project boundary. */
import { realpath } from "node:fs/promises";
import { tmpdir } from "node:os";
import { relative, resolve, sep } from "node:path";

export async function isIsolatedSandboxProjectRoot({ projectRoot, sourceRoot }) {
  const [project, source, temporaryRoots] = await Promise.all([
    realpath(projectRoot), realpath(sourceRoot),
    Promise.all([tmpdir(), "/tmp", "/private/tmp"].map((root) => realpath(root).catch(() => resolve(root)))),
  ]);
  return temporaryRoots.some((parent) => isSandboxPathInside({ parent, child: project }))
    && !isSandboxPathInside({ parent: source, child: project })
    && !isSandboxPathInside({ parent: project, child: source });
}

export function isSandboxPathInside({ parent, child }) {
  const path = relative(resolve(parent), resolve(child));
  return path === "" || (!path.startsWith(`..${sep}`) && path !== "..");
}
