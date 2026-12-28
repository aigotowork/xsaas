/** @aiPurpose Export the standalone viewer as one offline HTML file using the existing Vite toolchain. */
import { mkdir, mkdtemp, rename, rm, writeFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "vite";
import { viewerInputs } from "./inputs.mjs";

const stagingRoot = new URL("../../../tmp/scenario-viewer/", import.meta.url);
const outputDirectory = new URL("../../../dist/scenario-viewer/", import.meta.url);
await mkdir(stagingRoot, { recursive: true });
const staging = await mkdtemp(fileURLToPath(new URL("export-", stagingRoot)));
try {
  const result = await build({ configFile: viewerInputs().configFile, build: { outDir: staging, license: true, write: false } });
  const outputs = [result].flat().flatMap((bundle) => bundle.output);
  const assets = outputs.filter((item) => item.fileName.startsWith("assets/"));
  const scripts = assets.filter((item) => item.type === "chunk");
  const styles = assets.filter((item) => item.type === "asset" && item.fileName.endsWith(".css"));
  if (scripts.length !== 1 || styles.length !== 1 || assets.length !== 2) {
    throw new Error("Offline scenario viewer expects one bundled script and stylesheet.");
  }
  const script = scripts[0].code;
  const css = assetText(styles[0]);
  const licenses = assetText(outputs.find((item) => item.fileName === ".vite/license.md"));
  const html = `<!doctype html><!--\n${licenses.replaceAll("-->", "--&gt;")}\n--><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light dark"><title>Scenario report</title><style>${css.replace(/<\/style/gi, "<\\/style")}</style></head><body><div id="root"></div><script>(()=>{"use strict";${script.replace(/<\/script/gi, "<\\/script")}})();</script></body></html>\n`;
  const candidate = new URL("scenario-viewer.html", pathToFileURL(`${staging}/`));
  await writeFile(candidate, html);
  await mkdir(outputDirectory, { recursive: true });
  const output = new URL("scenario-viewer.html", outputDirectory);
  await rename(candidate, output);
  console.log(`Offline scenario viewer: ${fileURLToPath(output)}`);
} finally {
  await rm(staging, { recursive: true, force: true });
}

function assetText(asset) {
  if (!asset || asset.type !== "asset") {
    throw new Error("Offline scenario viewer is missing a required emitted asset.");
  }
  return typeof asset.source === "string" ? asset.source : new TextDecoder().decode(asset.source);
}
