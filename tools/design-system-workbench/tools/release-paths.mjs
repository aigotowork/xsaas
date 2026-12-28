import { pathToFileURL } from "node:url";
import { resolveApplicationContext } from "@xsaas/tooling/application/context.mjs";

const context = resolveApplicationContext();
export const releaseDirectory = pathToFileURL(`${context.outputRoot}/design-system-workbench/`);
export const releaseHtml = new URL("design-system.html", releaseDirectory);
