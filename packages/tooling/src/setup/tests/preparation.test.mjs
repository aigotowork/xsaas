import { afterEach, describe, expect, test, vi } from "vitest";

import { PREPARATION_COMMANDS } from "../ui/preparation-contracts.ts";
import { createPreparationActions } from "../ui/preparation.ts";

afterEach(() => vi.useRealTimers());

function controlled({ environment = {} } = {}) {
  let execution;
  let finish;
  const run = vi.fn((input) => {
    execution = input;
    return new Promise((resolve) => { finish = resolve; });
  });
  const getEnvironment = vi.fn(() => environment);
  const actions = createPreparationActions({ runner: { run }, getEnvironment });
  return { actions, run, getEnvironment, execution: () => execution, finish: (code) => finish(code) };
}

async function started(control) {
  await vi.waitFor(() => expect(control.run).toHaveBeenCalled());
  return control.execution();
}

describe("fixed preparation actions", () => {
  test("does nothing until an allowlisted action is explicitly requested", () => {
    const control = controlled();
    expect(control.actions.current()).toBeUndefined();
    expect(control.run).not.toHaveBeenCalled();
    for (const action of ["constructor", "__proto__", "gh auth token", "github-login;echo token", null, { command: "sh" }]) {
      expect(() => control.actions.start({ action })).toThrow("invalid-action");
    }
    expect(control.run).not.toHaveBeenCalled();
    expect(control.getEnvironment).not.toHaveBeenCalled();
  });

  test.each(Object.keys(PREPARATION_COMMANDS))("maps %s to fixed arguments without browser-supplied paths or env", async (action) => {
    const control = controlled();
    const job = control.actions.start({ action, command: "sh", args: ["-c", "bad"], env: { SECRET: "bad" } });
    expect(job.state).toBe("running");
    const execution = await started(control);
    expect(execution.command).toBe(PREPARATION_COMMANDS[action].command === "node" ? process.execPath : PREPARATION_COMMANDS[action].command);
    expect(execution.args).toEqual(PREPARATION_COMMANDS[action].args);
    expect(execution.env.SECRET).toBeUndefined();
    execution.onOutput("live inspection output");
    expect(control.actions.current().output).toBe("live inspection output");
    control.finish(0);
    await vi.waitFor(() => expect(job.state).toBe("succeeded"));
    expect(job.code).toBe(0);
    expect(job.finishedAt).toBeTypeOf("number");
  });

  test("reads fresh private proxy settings, redacts split secrets and strips terminal controls", async () => {
    const environment = {
      AUTH_SECRET: "private-configuration-sentinel",
      HTTPS_PROXY: "http://operator:proxy-password@proxy.example:3128",
      https_proxy: "http://operator:proxy-password@proxy.example:3128",
      NO_PROXY: "localhost,127.0.0.1",
      SETUP_ADMIN_PASSWORD: "private-password-sentinel",
    };
    const control = controlled({ environment });
    const job = control.actions.start({ action: "github-status" });
    const execution = await started(control);
    expect(execution.env.HTTPS_PROXY).toBe(environment.HTTPS_PROXY);
    expect(execution.env.NODE_USE_ENV_PROXY).toBe("1");
    expect(execution.env.SETUP_ADMIN_PASSWORD).toBeUndefined();
    expect(environment.SETUP_ADMIN_PASSWORD).toBe("private-password-sentinel");
    execution.onOutput("\u001b[31mprivate-config");
    expect(job.output).not.toContain("private-config");
    execution.onOutput("uration-sentinel\u001b[0m\nhttp://operator:proxy-pass");
    expect(job.output).not.toContain("proxy-pass");
    execution.onOutput("word@proxy.example:3128\nprivate-password-sentinel\nghp_fixturetoken\n");
    expect(job.output).not.toContain("private-");
    expect(job.output).not.toContain("proxy-password");
    expect(job.output).not.toContain("ghp_fixturetoken");
    expect(job.output).not.toContain("\u001b");
    control.finish(1);
    await vi.waitFor(() => expect(job.state).toBe("failed"));
    environment.NO_PROXY = "updated.example";
    control.actions.start({ action: "pnpm-version" });
    await vi.waitFor(() => expect(control.run).toHaveBeenCalledTimes(2));
    expect(control.execution().env.NO_PROXY).toBe("updated.example");
    control.actions.stop();
  });

  test.each(["github-login", "wrangler-login"])("%s establishes local OAuth without inherited API-token authentication", async (action) => {
    const control = controlled({ environment: { GH_TOKEN: "gh-fixture", GITHUB_TOKEN: "github-fixture", CLOUDFLARE_API_TOKEN: "cf-fixture" } });
    control.actions.start({ action });
    const execution = await started(control);
    if (action === "github-login") {
      expect(execution.env.GH_TOKEN).toBeUndefined();
      expect(execution.env.GITHUB_TOKEN).toBeUndefined();
      expect(execution.args).toContain("--web");
      expect(execution.args).toContain("--skip-ssh-key");
    } else {
      expect(execution.env.CLOUDFLARE_API_TOKEN).toBeUndefined();
      expect(execution.args).toContain("--browser=false");
    }
    control.actions.stop();
  });

  test("rejects concurrent work and cancellation keeps late completion from replacing the result", async () => {
    const control = controlled();
    const job = control.actions.start({ action: "github-login" });
    const execution = await started(control);
    expect(() => control.actions.start({ action: "node-version" })).toThrow("preparation-running");
    expect(() => control.actions.cancel({ jobId: "different-job" })).toThrow("preparation-not-found");
    control.actions.cancel({ jobId: job.id });
    expect(execution.signal.aborted).toBe(true);
    expect(job.state).toBe("cancelled");
    execution.onOutput("late output must not appear");
    control.finish(0);
    await Promise.resolve();
    expect(job.state).toBe("cancelled");
    expect(job.output).toBe("");
    expect(control.actions.cancel({ jobId: job.id }).state).toBe("cancelled");
  });

  test("stops flooding output at a fixed bound", async () => {
    const control = controlled();
    const job = control.actions.start({ action: "node-version" });
    const execution = await started(control);
    execution.onOutput("x".repeat(100_000));
    expect(job.output.length).toBeLessThanOrEqual(65_536);
    expect(job.state).toBe("failed");
    expect(job.reason).toBe("output-limit");
    expect(execution.signal.aborted).toBe(true);
  });

  test("times out a command and aborts its runner", async () => {
    vi.useFakeTimers();
    const control = controlled();
    const job = control.actions.start({ action: "wrangler-login" });
    await Promise.resolve();
    await vi.advanceTimersByTimeAsync(600_001);
    expect(job.state).toBe("failed");
    expect(job.reason).toBe("timeout");
    expect(control.execution().signal.aborted).toBe(true);
  });

  test("retains only a safe reason when process startup fails", async () => {
    const actions = createPreparationActions({ getEnvironment: () => ({}), runner: { run: async () => { throw new Error("sensitive-provider-error"); } } });
    const job = actions.start({ action: "pnpm-version" });
    await vi.waitFor(() => expect(job.state).toBe("failed"));
    expect(job.reason).toBe("start-failed");
    expect(JSON.stringify(job)).not.toContain("sensitive-provider-error");
  });
});
