import { spawn } from "node:child_process";
import { constants } from "node:os";
import { pathToFileURL } from "node:url";
import { resolveApplicationContext } from "../../packages/tooling/src/application/context.mjs";
import { repositoryEnvironment } from "../../packages/tooling/src/application/launcher.mjs";
import { checkStagePlan, gateNeedsApplication, gateStagePlan, stageNeedsApplication } from "./stage-plan.mjs";

/** Select a native command from the same registry used by full gates. */
export function checkStage({ name, args = [], project, context }) {
  const application = context ?? (stageNeedsApplication({ name, project }) ? resolveApplicationContext() : undefined);
  return checkStagePlan({ name, args, project, context: application });
}

/** Run the existing gate steps sequentially; the outer check runner owns cancellation and deadlines. */
export async function runStages({ gate, stages }) {
  for (const { name, command, args, cwd, env, repository } of stages) {
    const started = performance.now();
    const label = gate + "/" + name;
    process.stderr.write("[check-stage] " + label + ": starting\n");
    const code = await new Promise((complete) => {
      const childEnv = repository ? repositoryEnvironment({ root: cwd ?? process.cwd(), env: env ?? process.env }) : env;
      const child = spawn(command, args, { cwd, env: childEnv, stdio: "inherit" });
      child.once("error", (error) => {
        process.stderr.write("[check-stage] " + label + ": " + error.message + "\n");
        complete(127);
      });
      child.once("close", (exitCode, signal) => complete(exitCode ?? (signal ? 128 + (constants.signals[signal] ?? 0) : 1)));
    });
    process.stderr.write("[check-stage] " + label + ": exit " + code + " after " + Math.round(performance.now() - started) + "ms\n");
    if (code !== 0) {
      return code;
    }
  }
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [gate, ...args] = process.argv.slice(2);
  if (gate === "--help" || gate === "-h") {
    process.stdout.write("Usage: node scripts/checks/stages.mjs <lint|lint-fix|styles|typecheck|engineering|build> [arguments for the final step]\nRun through the package commands to retain workspace ownership and deadlines.\nStage progress and elapsed milliseconds go to stderr; child output and failures pass through.\n");
  } else {
    try {
      const context = gateNeedsApplication({ gate }) ? resolveApplicationContext() : undefined;
      const stages = gateStagePlan({ gate, args, context });
      process.exitCode = await runStages({ gate, stages });
    } catch (error) {
      process.stderr.write(error.message + "\n");
      process.exitCode = 2;
    }
  }
}
