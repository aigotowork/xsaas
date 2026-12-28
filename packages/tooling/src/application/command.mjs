import { rm } from "node:fs/promises";
import { globSync } from "node:fs";
import path from "node:path";

import { resolveApplicationContext } from "./context.mjs";
import { createApplication, formatCreateSummary, parseCreateArgs } from "./create-app.mjs";
import { launcher } from "./launcher.mjs";
import { parseWranglerConfig } from "../utils/parse-wrangler.mjs";
import { applicationCommandInvocation, applicationCommandSequence } from "./command-plan.mjs";

/** Native commands share one application projection, including nested generation and supervision. */
export async function runApplicationCommand({ context, name, args = [] }) {
  const run = ({ command, args: commandArgs, cwd, env }) => launcher({ app: context.id, root: context.repoRoot, command, args: commandArgs, cwd, env: { ...process.env, ...env } });
  const clientTests = name === "test:clients" ? globSync("packages/tests/*.test.mjs", { cwd: context.repoRoot }) : undefined;
  const invocation = applicationCommandInvocation({ context, name, args, clientTests });
  if (invocation) {
    return run(invocation);
  }
  const sequence = applicationCommandSequence({ name });
  if (sequence) {
    return runCommandSequence({ context, names: sequence, args });
  }
  if (["build:prod", "deploy"].includes(name)) {
    return runDeploymentCommand({ context, name, args, run });
  }
  if (["check:startup", "preview", "deploy:dryrun"].includes(name)) {
    return runBuiltWorkerCommand({ context, name, args, run });
  }
  if (["db:migrate:dev", "db:seed"].includes(name)) {
    return runDatabaseCommand({ context, name, args, run });
  }
  if (name === "clean") {
    await rm(context.outputRoot, { recursive: true, force: true });
    await rm(context.cacheRoot, { recursive: true, force: true });
    return 0;
  }
  if (name === "reset") {
    await rm(context.localStateRoot, { recursive: true, force: true });
    const migrated = await runApplicationCommand({ context, name: "db:migrate:dev" });
    return migrated === 0 ? runApplicationCommand({ context, name: "db:seed" }) : migrated;
  }
  throw new Error(`Unknown application command: ${name}`);
}

async function runCommandSequence({ context, names, args }) {
  for (const name of names) {
    const code = await runApplicationCommand({ context, name, args });
    if (code !== 0) {
      return code;
    }
  }
  return 0;
}

async function runDeploymentCommand({ context, name, args, run }) {
  if (name === "deploy") {
    const code = await run({ command: process.execPath, args: [path.join(context.repoRoot, "packages/tooling/src/operations/check-deploy-site-url.mjs")] });
    if (code !== 0) {
      return code;
    }
  }
  return run({ command: "vinext-cloudflare", args: ["deploy", ...(name === "build:prod" ? ["--dry-run"] : []), ...args], cwd: context.hostRoot });
}

function runDatabaseCommand({ context, name, args, run }) {
  const database = parseWranglerConfig({ context }).d1_databases?.find((entry) => entry.binding === "D1_DB");
  if (!database?.database_name) {
    throw new Error(`Application ${context.id} has no D1_DB binding.`);
  }
  const operation = name === "db:seed" ? ["execute", database.database_name, "--file", path.join(context.databaseRoot, "seed.sql")] : ["migrations", "apply", database.database_name];
  return run({ command: "wrangler", args: ["d1", ...operation, "--local", "--config", context.wranglerConfigPath, "--persist-to", context.localStateRoot, ...args], cwd: context.hostRoot });
}

/** Build before consuming its native Wrangler config; preview alone supplies a local site origin. */
async function runBuiltWorkerCommand({ context, name, args, run }) {
  const previewOrigin = `http://localhost:${context.ports.host + 100}`;
  const built = name === "preview"
    ? await run({ command: process.execPath, args: [path.join(context.repoRoot, "packages/tooling/src/application/command.mjs"), "--app", context.id, "build"], env: { NEXT_PUBLIC_SITE_URL: previewOrigin } })
    : await runApplicationCommand({ context, name: "build" });
  if (built !== 0) {
    return built;
  }
  const config = path.join(context.hostOutputRoot, "server/wrangler.json");
  const selected = name === "check:startup" ? ["check", "startup", "--config", config]
    : name === "deploy:dryrun" ? ["deploy", "--config", config, "--outdir", path.join(context.outputRoot, "worker"), "--dry-run"]
      : ["dev", "--config", config, "--port", String(context.ports.host + 100), "--persist-to", context.localStateRoot];
  return run({ command: "wrangler", args: [...selected, ...args], cwd: context.hostRoot });
}

if (import.meta.main) {
  const argv = process.argv.slice(2);
  if (argv[0] === "create") {
    const result = createApplication(parseCreateArgs(argv.slice(1)));
    process.stdout.write(formatCreateSummary(result));
    process.exitCode = 0;
  } else {
    const [flag, app, name, ...args] = argv;
    if (flag !== "--app" || !app || !name) {
      throw new Error("Usage: node packages/tooling/src/application/command.mjs --app <id> <command> [args...] | create <id> [--from example|fieldnotes|starter] [--name \"Display Name\"] [--project-name <name>] [--ports-base <num>] [--dry-run]");
    }
    process.exitCode = await runApplicationCommand({ context: resolveApplicationContext({ app }), name, args });
  }
}
