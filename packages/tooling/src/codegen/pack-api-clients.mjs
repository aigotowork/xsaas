import { resolveApplicationContext } from "../application/context.mjs";
import { execFile } from "node:child_process";
import { appendFile, readFile } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";

const application = resolveApplicationContext();
const ROOT = application.repoRoot;
const archives = { public: [], admin: [] };
for (const [surface, sources] of [["public", ["sdk", "cli"]], ["admin", ["admin-sdk", "admin-cli"]]]) {
  for (const source of sources) {
    const owner = path.join(application.clientsRoot, source);
    const manifest = JSON.parse(await readFile(path.join(owner, "package.json"), "utf8"));
    const directory = path.resolve(owner, manifest.publishConfig.directory);
    const release = JSON.parse(await readFile(path.join(directory, "package.json"), "utf8"));
    if (release.name !== manifest.name || release.version !== manifest.version || release.private !== (surface === "admin")) {
      throw new Error(`Rebuild ${source} before packing: release metadata does not match its source or audience.`);
    }
    const archive = path.join(directory, `${path.basename(directory)}-${release.version}.tgz`);
    await promisify(execFile)("pnpm", ["pack", "--out", archive], { cwd: directory });
    archives[surface].push(path.relative(ROOT, archive));
    process.stderr.write(`Packed ${surface} client: ${path.relative(ROOT, archive)}\n`);
  }
}
if (process.env.GITHUB_OUTPUT) {
  for (const [surface, filenames] of Object.entries(archives)) {
    await appendFile(process.env.GITHUB_OUTPUT, `${surface}<<CLIENT_ARCHIVES\n${filenames.join("\n")}\nCLIENT_ARCHIVES\n`);
  }
}
