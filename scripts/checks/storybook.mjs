import { spawn } from "node:child_process";
import { parseCLI } from "vitest/node";
import { resolveApplicationContext } from "../../packages/tooling/src/application/context.mjs";
import { STORYBOOK_SELECTION_ENV, validateStoryFiles } from "../../tools/storybook/story-selection.mjs";

const args = ["run", "--config", "vitest.storybook.config.ts", ...process.argv.slice(2)];
let child;
try {
  const { filter, options } = parseCLI(["vitest", ...args]);
  const env = { ...process.env };
  delete env[STORYBOOK_SELECTION_ENV];
  if (!options.help && filter.length > 0 && filter.every((filename) => /\.stories\.tsx?$/.test(filename))) {
    const files = validateStoryFiles({ files: filter, root: process.cwd() });
    env[STORYBOOK_SELECTION_ENV] = JSON.stringify(files);
    process.stderr.write(`[storybook] Indexing ${files.length} explicit story files; native project and test filters remain active.\n`);
  }
  if (!options.help) {
    const application = resolveApplicationContext();
    env.NEXT_PUBLIC_SITE_URL = `https://${application.id}.storybook.example.test`;
  }
  process.stderr.write(`[storybook] Starting native Vitest after ${Math.round(process.uptime() * 1000)}ms of runner startup.\n`);
  child = spawn("vitest", args, { env, stdio: "inherit" });
} catch (error) {
  process.stderr.write(`${error.message}\nGuidance: scripts/checks/README.md\n`);
  process.exitCode = 2;
}
if (child) {
  child.once("error", (error) => {
    process.stderr.write(`Unable to start Storybook tests: ${error.message}\n`);
    process.exitCode = 127;
  });
  child.once("close", (code, signal) => {
    if (signal) {
      process.kill(process.pid, signal);
    } else {
      process.exitCode = code;
    }
  });
}
