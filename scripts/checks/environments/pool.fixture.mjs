import { once } from "node:events";
import { runCheck } from "../run.mjs";
import { acquireLease, releaseLease } from "./pool.mjs";
import { runPooledCheck } from "./launch.mjs";

const input = JSON.parse(process.env.XSAAS_POOL_FIXTURE ?? "null");

if (input?.mode === "lease") {
  const abort = new AbortController();
  process.on("SIGTERM", () => abort.abort(Object.assign(new Error("fixture cancelled"), { code: 143 })));
  const released = once(process, "message");
  try {
    const lease = await acquireLease({ ...input, capacity: () => ({ slots: input.capacity ?? 2, reason: "fixture memory sample" }), signal: abort.signal, report: (line) => process.send({ event: "waiting", line }), beforeRecoveryRemove: input.holdRecovery ? async ({ id }) => {
      const resume = once(process, "message");
      process.send({ event: "recovering", id });
      await resume;
    } : undefined });
    process.send({ event: "acquired", id: lease.id });
    await released;
    await releaseLease({ lease, result: { exitCode: 0, status: "passed" }, beforeRemove: input.holdCleanup ? async () => {
      const resume = once(process, "message");
      process.send({ event: "cleaning", id: lease.id });
      await resume;
      if (input.failCleanup) {
        throw new Error("fixture directory cleanup denied");
      }
    } : undefined });
    process.exitCode = 0;
  } catch (error) {
    process.send({ event: "failure", code: error.code, message: error.message });
    process.exitCode = typeof error.code === "number" ? error.code : 1;
  }
  process.disconnect();
} else if (input?.mode === "run" && !process.argv[2]) {
  if (input.denyCleanup) {
    const nativeKill = process.kill.bind(process);
    process.kill = (pid, signal) => {
      if (pid < 0 && signal === "SIGKILL") {
        throw Object.assign(new Error("fixture cleanup denied"), { code: "EPERM" });
      }
      return nativeKill(pid, signal);
    };
  }
  process.exitCode = await runPooledCheck({ ...input, env: process.env, command: process.execPath, capacity: () => ({ slots: 2, reason: "fixture memory sample" }), supervise: runCheck });
  process.disconnect();
}
