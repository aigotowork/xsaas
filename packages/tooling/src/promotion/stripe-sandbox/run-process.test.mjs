/** @aiPurpose Exercise real local child capture without launching Stripe or a browser. */
import { expect, test } from "vitest";
import { baseChildEnvironment, runCaptured } from "./run-process.mjs";

test("capture retains both output streams and the original failing exit", async () => {
  const result = await runCaptured({ command: process.execPath,
    args: ["-e", "process.stdout.write('observed'); process.stderr.write('failed'); process.exitCode = 3"],
    cwd: process.cwd(), env: baseChildEnvironment() });
  expect(result).toEqual({ exitCode: 3, stdout: "observed", stderr: "failed" });
});

test("a child that cannot start returns the native failure contract", async () => {
  await expect(runCaptured({ command: process.execPath, args: [],
    cwd: new URL("./missing-child-directory", import.meta.url), env: baseChildEnvironment() }))
    .rejects.toMatchObject({ code: "child_process_start_failed" });
});
