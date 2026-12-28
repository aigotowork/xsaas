import { build } from "esbuild";
import { appAliases, resolveApplicationContext } from "@xsaas/tooling/application/context.mjs";
import { mkdir, mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import { execFileSync } from "node:child_process";

const context = resolveApplicationContext();
const root = context.repoRoot + "/";
await mkdir(context.cacheRoot + "/design-system-workbench", { recursive: true });
const temporaryDirectory = await mkdtemp(context.cacheRoot + "/design-system-workbench/static-");
const temporary = temporaryDirectory + "/generate.mjs";
const target = new URL("static-fixture.html", import.meta.url);
try {
  await build({
    stdin: {
      contents: `import { renderToHTMLString } from '@tiptap/static-renderer/pm/html-string';
import { getTiptapBaseExtensions } from '@xsaas/ui/editor/tiptap-base-extensions.ts';
import { StaticCodeBlock } from '@xsaas/ui/editor/nodes/code-block-node/code-block-static-extension.ts';
import { NodeBackground } from '@xsaas/ui/editor/extensions/node-background-extension.ts';
import { editorFixture } from './tools/design-system-workbench/prototype/modules/editor/fixtures';
process.stdout.write(renderToHTMLString({content: editorFixture, extensions: [...getTiptapBaseExtensions({ codeBlockExtension: StaticCodeBlock }), NodeBackground]}) + '\\n');`,
      resolveDir: root,
      loader: "tsx",
    },
    outfile: temporary,
    platform: "node",
    format: "esm",
    bundle: true,
    packages: "external",
    alias: { ...appAliases(context).node.packageRoots, "@xsaas/app": context.appRoot, "server-only": `${root}/node_modules/server-only/empty.js` },
  });
  // This is a Node-only artifact generator. The empty marker has no behavior;
  // StaticCodeBlock is never imported into the browser graph.
  const html = execFileSync(process.execPath, [temporary], { cwd: root, encoding: "utf8" });
  if (process.argv.includes("--check")) {
    if (await readFile(target, "utf8") !== html) {
      throw new Error("Static fixture is stale; run generate-static.mjs");
    }
    console.log("Canonical static HTML matches fixture.");
  } else {
    await writeFile(target, html);
    console.log("Generated canonical static HTML fixture.");
  }
} finally {
  await rm(temporaryDirectory, { recursive: true, force: true });
}
