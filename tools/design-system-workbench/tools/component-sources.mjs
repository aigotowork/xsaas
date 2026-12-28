/** @aiPurpose Classify design-system source roles and discover production components independently of the preview catalog. */
import { readdir } from "node:fs/promises";

const componentRoot = new URL("../../../packages/ui/src/components/", import.meta.url);
// Storybook and test/preview fixtures have their own hosts, not production component specimens.
const auxiliary = /\.(?:test|spec|fixture|preview|stories)\.[cm]?[jt]sx?$/;

/** @aiPurpose Keep standalone and aggregate coverage tied to real component files. @aiUsage Compare mounted specimen sources against this disk discovery, never against the preview catalog. */
export async function discoverComponentSources() {
  return (await readdir(componentRoot, { recursive: true }))
    .filter((path) => path.endsWith(".tsx") && !isAuxiliarySource(path))
    .map((path) => "packages/ui/src/components/" + path.replaceAll("\\", "/"))
    .sort();
}

/** @aiPurpose Identify hosted test and preview sources. @aiUsage Share this role classification across component and editor coverage readers. */
export function isAuxiliarySource(path) {
  return auxiliary.test(path);
}
