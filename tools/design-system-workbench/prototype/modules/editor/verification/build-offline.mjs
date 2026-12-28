import { readFile, readdir, rm, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { build } from "vite";

const evidence = new URL("../../../../../../tmp/design-system-workbench/editor/", import.meta.url);
const output = new URL(".build/", evidence);
await build({
  configFile: fileURLToPath(new URL("../../../vite.config.mts", import.meta.url)),
  build: {
    outDir: fileURLToPath(output),
    rollupOptions: { input: fileURLToPath(new URL("preview.html", import.meta.url)) },
  },
});
const assets = new URL("assets/", output);
const files = await readdir(assets);
const scripts = files.filter((name) => name.endsWith(".js"));
const styles = files.filter((name) => name.endsWith(".css"));
if (scripts.length !== 1 || styles.length !== 1) {
  throw new Error("Expected one local module script and stylesheet.");
}
const [script, css] = await Promise.all([readFile(new URL(scripts[0], assets), "utf8"), readFile(new URL(styles[0], assets), "utf8")]);
const html = `<!doctype html><html lang="zh"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Editor offline verification</title><style>${css.replaceAll("</style", "<\\/style")}</style></head><body><div id="root"></div><script>"use strict";${script.replaceAll("</script", "<\\/script")}</script></body></html>`;
await writeFile(new URL("offline.html", evidence), html);
await rm(output, { recursive: true, force: true });
