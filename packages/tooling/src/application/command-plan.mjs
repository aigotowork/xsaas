import path from "node:path";
import { checkoutRecoveryInvocation } from "../promotion/stripe-sandbox/checkout-recovery/integration/phase-plan.mjs";

const TOOL_COMMANDS = {
  setup: ["setup/index.ts", ["--conditions=react-server", "--use-env-proxy"]],
  "setup:ui": ["setup/ui/index.ts", ["--use-env-proxy"]],
  "config:generate": ["setup/env-example.ts"],
  "config:check": ["setup/env-example.ts", [], ["--check"]],
  "generate:actions": ["codegen/generate-server-actions.mjs"],
  "openapi:generate": ["codegen/generate-openapi.mjs", [], ["--write"]],
  "generate:api-clients": ["codegen/generate-api-clients.mjs"],
  "build:clients": ["codegen/build-api-clients.mjs"],
  "pack:clients": ["codegen/pack-api-clients.mjs"],
  "i18n:generate": ["i18n/generate.mjs"],
  "i18n:check": ["i18n/check.mjs"],
  "i18n:review": ["i18n/review.mjs"],
  "swagger:prepare": ["commands/prepare-swagger-ui.mjs"],
  "billing:catalog:check": ["commands/billing-bindings-check.ts"],
  "db:generate": ["database/generate.mjs"],
  "stripe:setup": ["commands/stripe-setup.mjs"],
  "stripe:sandbox": ["promotion/stripe-sandbox/run.mjs"],
  "stripe:checkout-recovery": ["promotion/stripe-sandbox/checkout-recovery/integration/run.ts"],
  "logo:generate": ["commands/generate-logo-assets.mjs"],
  "email:preview": ["commands/preview-emails.mjs"],
  "seo:check": ["commands/seo-check.ts"],
  "metrics:report": ["commands/render-metrics-report.mjs"],
  "metrics:ttfb": ["commands/measure-ttfb.mjs"],
  "perf:audit": ["commands/audit-trace-performance.mjs"],
  "perf:collect": ["commands/collect-scenario-telemetry.mjs", ["--use-env-proxy"]],
  "perf:report": ["commands/build-scenario-report.mjs"],
};

const SANDBOX_TEST_CONFIGS = {
  "test:subscription-renewal": "unit.config.mts",
  "test:subscription-renewal:helper-import": "helper-import.config.mts",
};

/** Ordered native sequences are consumed by the real runner and input planner. */
export function applicationCommandSequence({ name }) {
  return {
    generate: ["i18n:generate", "generate:actions", "openapi:generate", "generate:api-clients"],
    "generate:clients": ["generate:actions", "generate:api-clients"],
    dev: ["i18n:generate", "i18n:check", "generate:actions", "swagger:prepare", "dev:host"],
  }[name];
}

/** Plan one native invocation from explicit context and already discovered inputs. */
export function applicationCommandInvocation({ context, name, args = [], clientTests }) {
  const checkout = checkoutRecoveryInvocation({ application: context, name, args });
  if (checkout) {
    return checkout;
  }
  if (Object.hasOwn(TOOL_COMMANDS, name)) {
    const [entry, nodeArgs = [], fixed = []] = TOOL_COMMANDS[name];
    return { command: process.execPath, args: [...nodeArgs, path.join(context.repoRoot, "packages/tooling/src", entry), ...fixed, ...args] };
  }
  if (Object.hasOwn(SANDBOX_TEST_CONFIGS, name)) {
    const config = path.join(context.repoRoot, "packages/tooling/src/promotion/stripe-sandbox/subscription-renewal/integration", SANDBOX_TEST_CONFIGS[name]);
    return { command: "vitest", args: ["run", "--config", config, ...args] };
  }
  if (["build", "lint", "lint:fix", "typecheck", "lint:styles"].includes(name)) {
    const gate = { "lint:fix": "lint-fix", "lint:styles": "styles" }[name] ?? name;
    return { command: process.execPath, args: ["scripts/checks/run.mjs", name === "build" ? "600" : "300", process.execPath, "scripts/checks/stages.mjs", gate, ...args] };
  }
  if (["bundle", "dev:host", "start", "check:vinext"].includes(name)) {
    const action = { bundle: "build", "dev:host": "dev", start: "start", "check:vinext": "check" }[name];
    return { command: "vinext", args: [action, ...args], cwd: context.hostRoot };
  }
  if (["dev:client", "dev:admin", "build:client", "build:admin"].includes(name)) {
    const [action, target] = name.split(":");
    return { command: "vite", args: [...(action === "build" ? ["build"] : []), "--config", path.join(context[`${target}Root`], "vite.config.ts"), ...args], cwd: context[`${target}Root`] };
  }
  if (name === "cf-typegen") {
    return {
      command: "wrangler",
      args: [
        "types",
        "worker-configuration.d.ts",
        "--config",
        path.relative(context.hostRoot, context.wranglerConfigPath),
        "--env-file",
        path.relative(context.hostRoot, context.envExamplePath),
        "--strict-vars=false",
        ...args,
      ],
      cwd: context.hostRoot,
    };
  }
  if (name === "test:clients") {
    if (!Array.isArray(clientTests) || clientTests.some((file) => typeof file !== "string")) {
      throw new Error("Client test planning requires the caller's discovered source inputs.");
    }
    return { command: process.execPath, args: ["scripts/checks/run.mjs", "120", process.execPath, "--test", "--test-concurrency=1", ...clientTests, ...args] };
  }
}
