import path from "node:path";
import { sandboxChildInputs } from "../../child-inputs.mjs";

const DIRECTORY = "packages/tooling/src/promotion/stripe-sandbox/checkout-recovery/integration";
const COMMANDS = {
  "test:checkout-recovery:bootstrap": "bootstrap",
  "test:checkout-recovery:journey": "journey",
};

/** Local target operations retain the guarded phase adapter before any Vitest load. */
export function checkoutRecoveryInvocation({ application, name, args = [] }) {
  if (Object.hasOwn(COMMANDS, name)) {
    const phase = COMMANDS[name];
    return { command: process.execPath, args: [path.join(application.repoRoot, DIRECTORY, "phase.ts"), "--phase", phase, ...args] };
  }
}

/** Only this snapshot's target-facing operation consumes its local config. */
export function checkoutRecoveryPhasePlan({ application, phase }) {
  if (!Object.values(COMMANDS).includes(phase)) {
    throw new Error("checkout_execution:invalid_phase");
  }
  const config = path.join(application.repoRoot, DIRECTORY, `${phase}.config.ts`);
  return { producerRoot: application.repoRoot, cwd: application.repoRoot, application,
    command: "vitest", args: ["run", "--config", config], config };
}

/** Source and isolated target producers remain separate even with the same app id. */
export function checkoutRecoveryPlan({ sourceApplication, targetApplication }) {
  if (sourceApplication.id !== targetApplication.id || sourceApplication.repoRoot === targetApplication.repoRoot) {
    throw new Error("checkout_execution:source_target_identity");
  }
  const common = { cwd: targetApplication.repoRoot, application: targetApplication };
  const phases = Object.fromEntries(Object.entries(COMMANDS).map(([name, phase]) => [phase, {
    ...common, producerRoot: targetApplication.repoRoot, command: process.execPath,
    args: [path.join(targetApplication.repoRoot, "packages/tooling/src/application/command.mjs"), "--app", targetApplication.id, name,
      "--source-root", sourceApplication.repoRoot],
  }]));
  return { ...phases, catalog: { ...common, producerRoot: sourceApplication.repoRoot, command: process.execPath,
    args: [sandboxChildInputs({ root: sourceApplication.repoRoot }).catalog] } };
}
