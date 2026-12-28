import { globSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { applicationTestPaths, checkApplication, nativeUnitFiles } from "./application.mjs";
import { runStages } from "./stages.mjs";
import { unitSelection, unitStagePlan } from "./unit-plan.mjs";

/** Preserve native test registration and the original supervised Vitest worker budget. */
export function planUnitChecks({ application, args = [] }) {
  const selection = unitSelection({ args, native: nativeUnitFiles({ application }) });
  let candidates = [];
  if (selection.needsCandidates) {
    const paths = applicationTestPaths({ application });
    candidates = globSync(paths.unit, { cwd: application.repoRoot, exclude: paths.unitExclude });
  }
  return unitStagePlan({ selection, candidates });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    process.exitCode = await runStages({ gate: "unit", stages: planUnitChecks({ application: checkApplication(), args: process.argv.slice(2) }) });
  } catch (error) {
    process.stderr.write(`Unit selection failed: ${error.message}\n`);
    process.exitCode = 2;
  }
}
