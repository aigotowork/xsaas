import { mkdir, mkdtemp, readFile, readdir, rename, rm, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "vite";
import { resolveApplicationContext } from "@xsaas/tooling/application/context.mjs";
import { releaseDirectory, releaseHtml } from "./release-paths.mjs";

const owner = new URL("../", import.meta.url);
const context = resolveApplicationContext();
const stagingRoot = pathToFileURL(`${context.cacheRoot}/design-system-workbench/`);
execFileSync(process.execPath, [fileURLToPath(new URL("prototype/modules/editor/verification/generate-static.mjs", owner))], { stdio: "inherit" });
await mkdir(stagingRoot, { recursive: true });
const staging = await mkdtemp(fileURLToPath(new URL("build-", stagingRoot)));
try {
  await build({ configFile: fileURLToPath(new URL("prototype/vite.config.mts", owner)), build: { outDir: staging, license: true } });
  const assets = new URL("assets/", pathToFileURL(`${staging}/`));
  const files = await readdir(assets);
  const scripts = files.filter((name) => name.endsWith(".js"));
  const styles = files.filter((name) => name.endsWith(".css"));
  if (files.length !== 2 || scripts.length !== 1 || styles.length !== 1) {
    throw new Error("The offline export expects one self-contained script and stylesheet, with no external assets.");
  }
  const [script, css, licenses] = await Promise.all([
    readFile(new URL(scripts[0], assets), "utf8"),
    readFile(new URL(styles[0], assets), "utf8"),
    readFile(new URL(".vite/license.md", pathToFileURL(`${staging}/`)), "utf8"),
  ]);
  // Inline classic scripts work on file://; the strict closure keeps bundled names
  // private when browser tools or addons install globals such as window.axe.
  const html = `<!doctype html><!--\n${licenses.replaceAll("-->", "--&gt;")}\n--><html lang="zh-CN"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"><title>设计系统工作台 · 实验</title><style>${css.replaceAll("</style", "<\\/style")}</style></head><body><div id="root"></div><script>(()=>{"use strict";${script.replaceAll("</script", "<\\/script")}})();</script></body></html>\n`;
  const candidate = new URL("design-system.html", pathToFileURL(`${staging}/`));
  await writeFile(candidate, html);
  await mkdir(releaseDirectory, { recursive: true });
  await rename(candidate, releaseHtml);
  for (const name of await readdir(releaseDirectory)) {
    if (name !== "design-system.html") {
      await rm(new URL(name, releaseDirectory), { recursive: true, force: true });
    }
  }
  console.log(`Offline workbench: ${fileURLToPath(releaseHtml)}`);
} finally {
  await rm(staging, { recursive: true, force: true });
}
