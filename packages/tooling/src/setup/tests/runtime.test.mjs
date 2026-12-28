import { afterEach, expect, test, vi } from "vitest";
import { runCommand } from "../runtime.ts";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

test("keeps stdin and child diagnostics private while capturing a command result", async () => {
  const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
  const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
  const result = await runCommand({ command: process.execPath, args: ["-e", "process.stdin.on('data', chunk => process.stdout.write(chunk));process.stderr.write('synthetic-private-diagnostic')"], input: "synthetic-secret-via-stdin" });
  expect(result).toEqual({ code: 0, stdout: "synthetic-secret-via-stdin", stderr: "synthetic-private-diagnostic" });
  expect(log).not.toHaveBeenCalled();
  expect(error).not.toHaveBeenCalled();
}, 20_000);

test("reports a missing executable without exposing stdin or environment values", async () => {
  const result = await runCommand({ command: "xsaas-setup-synthetic-nonexistent-command", input: "synthetic-private-input", env: { PRIVATE_TEST_VALUE: "synthetic-private-environment" } });
  expect(result.code).toBe(127);
  expect(JSON.stringify(result)).not.toContain("synthetic-private");
}, 20_000);

test("does not forward an administrator bootstrap password to child tools", async () => {
  vi.stubEnv("SETUP_ADMIN_PASSWORD", "synthetic-parent-password");
  const result = await runCommand({ command: process.execPath, args: ["-e", "process.stdout.write(process.env.SETUP_ADMIN_PASSWORD || 'not-forwarded')"], env: { SETUP_ADMIN_PASSWORD: "synthetic-explicit-password" } });
  expect(result.code).toBe(0);
  expect(result.stdout).toBe("not-forwarded");
}, 20_000);
