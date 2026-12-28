import { expect, test, vi } from "vitest";
import { applicationCommandInvocation } from "./command-plan.mjs";
import { repositoryEnvironment } from "./launcher.mjs";
import { sandboxChildInputs } from "../promotion/stripe-sandbox/child-inputs.mjs";
import path from "node:path";

const root = path.resolve("isolated-plan-workspace");
const context = { id: "selected", repoRoot: root, appRoot: path.join(root, "apps/selected") };

test("plans selected Sandbox operations and shared child inputs without executing them", () => {
  const marker = "argument with spaces";
  const run = applicationCommandInvocation({ context, name: "stripe:sandbox", args: [marker] });
  expect(run.args).toEqual([path.join(root, "packages/tooling/src/promotion/stripe-sandbox/run.mjs"), marker]);
  for (const [name, file] of [["test:subscription-renewal", "unit.config.mts"], ["test:subscription-renewal:helper-import", "helper-import.config.mts"]]) {
    expect(applicationCommandInvocation({ context, name, args: [marker] })).toEqual({ command: "vitest", args: ["run", "--config", path.join(root, "packages/tooling/src/promotion/stripe-sandbox/subscription-renewal/integration", file), marker] });
  }
  expect(sandboxChildInputs({ root })).toEqual({ catalog: path.join(root, "packages/tooling/src/promotion/stripe-sandbox/catalog-fixture.mjs"), inspect: path.join(root, "packages/tooling/src/promotion/stripe-sandbox/inspect-events.mjs") });
});

test("client test planning accepts explicit discovery and never reads ambient selection", () => {
  vi.stubEnv("XSAAS_APP", "poison");
  try {
    expect(() => applicationCommandInvocation({ context, name: "test:clients" })).toThrow("discovered");
    expect(applicationCommandInvocation({ context, name: "test:clients", clientTests: ["exact.test.mjs"] }).args.at(-1)).toBe("exact.test.mjs");
    expect(applicationCommandInvocation({ context, name: "typecheck" }).args.at(-1)).toBe("typecheck");
  } finally {
    vi.unstubAllEnvs();
  }
});

test("repository child environments remove only owned resolver preloads and selection", () => {
  const hook = new URL("./register.mjs", import.meta.url).href;
  const external = "file:///unrelated/observer.mjs";
  const env = { XSAAS_APP: "poison", XSAAS_APP_ROOT: "/poison", XSAAS_WORKSPACE_ROOT: root, PATH: "kept", NODE_OPTIONS: `--conditions=react-server --import=${hook} --import '${external}' --enable-source-maps`, PRESERVED: "yes" };
  expect(repositoryEnvironment({ root, env })).toEqual({ PATH: "kept", NODE_OPTIONS: `--conditions=react-server --import '${external}' --enable-source-maps`, PRESERVED: "yes" });
  expect(env.XSAAS_APP).toBe("poison");
});
