import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, test } from "vitest";
import { runCheck } from "./run.mjs";

const RUNNER = new URL("./run.mjs", import.meta.url).href;
const TEST_TIMEOUT_MS = 15_000;
const directories = [];
const children = [];
const descendantFiles = [];

afterEach(() => {
  for (const file of descendantFiles.splice(0)) {
    if (existsSync(file)) {
      try {
        process.kill(Number(readFileSync(file, "utf8")), "SIGKILL");
      } catch (error) {
        if (error.code !== "ESRCH") {
          throw error;
        }
      }
    }
  }
  for (const child of children.splice(0)) {
    if (child.exitCode === null) {
      child.kill("SIGTERM");
    }
  }
  for (const directory of directories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("preserves command failure and releases ownership", async () => {
  const cwd = fixture();
  const first = start({ cwd, source: "process.exitCode = 7" });
  expect((await first.result).code).toBe(7);
  expect(existsSync(join(cwd, "node_modules/.cache/xsaas-check.lock"))).toBe(false);
  expect(await runCheck({ cwd, command: process.execPath, args: ["-e", "process.exitCode = 0"], timeoutMs: 5000 })).toBe(0);
}, TEST_TIMEOUT_MS);

test.skipIf(process.platform === "win32").each([
  [0, 1, false],
  [7, 7, false],
  [0, 1, true],
  [7, 7, true],
])("cleanup denial maps command exit %i to gate exit %i with observation denied=%s", async (commandExit, expectedExit, denyObservation) => {
  const cwd = fixture();
  const { source, pidFile } = leftoverCommand({ cwd, exitCode: commandExit });
  const result = await start({ cwd, source, denyCleanup: true, denyObservation }).result;
  const descendant = Number(readFileSync(pidFile, "utf8"));
  expect(result.code).toBe(expectedExit);
  expect(result.stderr).toContain("Cleanup failed: simulated cleanup denial");
  expect(result.stderr).toContain(`exit ${expectedExit} after`);
  const prefix = "[check] Cleanup context after failed signal: ";
  const context = JSON.parse(result.stderr.split("\n").find((line) => line.startsWith(prefix)).slice(prefix.length));
  expect(context).toMatchObject({
    signal: "SIGKILL",
    target: -context.child.pid,
    supervisor: { pid: expect.any(Number), uid: process.getuid(), euid: process.geteuid() },
    child: { exitCode: commandExit, signalCode: null },
    members: denyObservation ? null : expect.any(Array),
  });
  expect(alive(descendant)).toBe(true);
  if (!denyObservation) {
    expect(context.members.some((member) => member.pid === descendant)).toBe(true);
  }
  expect(existsSync(join(cwd, "node_modules/.cache/xsaas-check.lock"))).toBe(false);
}, TEST_TIMEOUT_MS);

test.skipIf(process.platform === "win32").each([0, 7])("does not signal a confirmed empty group after command exit %i", async (exitCode) => {
  const cwd = fixture();
  const result = await start({ cwd, source: `process.exitCode = ${exitCode}`, denyCleanup: true }).result;
  expect(result.code).toBe(exitCode);
  expect(result.stderr).not.toContain("FIXTURE_SIGKILL");
  expect(result.stderr).not.toContain("Cleanup failed");
  expect(existsSync(join(cwd, "node_modules/.cache/xsaas-check.lock"))).toBe(false);
}, TEST_TIMEOUT_MS);

test.skipIf(process.platform === "win32").each([0, 7])("preserves command exit %i when a group disappears between observation and signal", async (exitCode) => {
  const cwd = fixture();
  const { source, pidFile } = leftoverCommand({ cwd, exitCode });
  const result = await start({ cwd, source, cleanupRace: true }).result;
  expect(result.code).toBe(exitCode);
  expect(result.stderr).toContain("FIXTURE_SIGKILL");
  expect(result.stderr).not.toContain("Cleanup failed");
  await expect.poll(() => alive(Number(readFileSync(pidFile, "utf8")))).toBe(false);
  expect(existsSync(join(cwd, "node_modules/.cache/xsaas-check.lock"))).toBe(false);
}, TEST_TIMEOUT_MS);

test.skipIf(process.platform === "win32")("an empty process sample cannot override unconfirmed group liveness or cleanup denial", async () => {
  const cwd = fixture();
  const result = await start({ cwd, denyCleanup: true, unconfirmedGroup: true }).result;
  expect(result.code).toBe(1);
  expect(result.stderr).toContain("FIXTURE_SIGKILL");
  expect(result.stderr).toContain("Cleanup failed: simulated cleanup denial");
  expect(result.stderr).toContain('"members":[]');
}, TEST_TIMEOUT_MS);

test("times out and kills a descendant that ignores SIGTERM", async () => {
  const cwd = fixture();
  const pidFile = join(cwd, "descendant.pid");
  const descendant = `process.on('SIGTERM', () => {}); require('node:fs').writeFileSync(${JSON.stringify(pidFile)}, String(process.pid)); setInterval(() => {}, 1000)`;
  const source = `require('node:child_process').spawn(process.execPath, ['-e', ${JSON.stringify(descendant)}], {stdio:'inherit'}); setInterval(() => {}, 1000)`;
  const result = await start({ cwd, source, timeoutMs: 2500 }).result;
  expect(result.code).toBe(124);
  expect(result.stderr).toContain("timed out");
  expect(result.stderr).toContain("running");
  const pid = Number(readFileSync(pidFile, "utf8"));
  await expect.poll(() => alive(pid)).toBe(false);
}, TEST_TIMEOUT_MS);

test("rejects overlapping gates immediately and keeps the owner intact", async () => {
  const cwd = fixture();
  const first = start({ cwd, source: "setInterval(() => {}, 1000)" });
  await expect.poll(() => existsSync(join(cwd, "node_modules/.cache/xsaas-check.lock"))).toBe(true);
  const second = await start({ cwd, source: "throw new Error('must not run')" }).result;
  expect(second.code).toBe(75);
  expect(second.stderr).toContain("Busy");
  expect(alive(first.child.pid)).toBe(true);
  first.child.kill("SIGTERM");
  expect((await first.result).code).toBe(143);
}, TEST_TIMEOUT_MS);

test("allows nested gates in the owning process group", async () => {
  const cwd = fixture();
  const source = `import {runCheck} from ${JSON.stringify(RUNNER)}; process.exitCode = await runCheck({command:process.execPath,args:['-e','process.exitCode=9'],timeoutMs:5000});`;
  const result = await start({ cwd, source, module: true }).result;
  expect(result.code).toBe(9);
  expect(result.stderr).not.toContain("Busy");
}, TEST_TIMEOUT_MS);

test("cleans up descendants after a successful command exits", async () => {
  const cwd = fixture();
  const { source, pidFile } = leftoverCommand({ cwd });
  expect((await start({ cwd, source }).result).code).toBe(0);
  const pid = Number(readFileSync(pidFile, "utf8"));
  await expect.poll(() => alive(pid)).toBe(false);
}, TEST_TIMEOUT_MS);

test("recovers ownership after a previous supervisor disappeared", async () => {
  const cwd = fixture();
  const directory = join(cwd, "node_modules/.cache");
  mkdirSync(directory, { recursive: true });
  const exited = spawn(process.execPath, ["-e", ""], { stdio: "ignore" });
  await new Promise((resolve) => {
    exited.once("close", resolve);
  });
  writeFileSync(join(directory, "xsaas-check.lock"), JSON.stringify({ pid: exited.pid, command: "old-check" }));
  expect((await start({ cwd, source: "" }).result).code).toBe(0);
}, TEST_TIMEOUT_MS);

test("reports a missing executable as a failure and frees the lock", async () => {
  const cwd = fixture();
  const result = await start({ cwd, command: join(cwd, "does-not-exist") }).result;
  expect(result.code).toBe(127);
  expect(result.stderr).toContain("Unable to start");
  expect(existsSync(join(cwd, "node_modules/.cache/xsaas-check.lock"))).toBe(false);
}, TEST_TIMEOUT_MS);

function fixture() {
  const directory = mkdtempSync(join(tmpdir(), "gate-tests-"));
  directories.push(directory);
  return directory;
}

function leftoverCommand({ cwd, exitCode = 0 }) {
  const pidFile = join(cwd, "leftover.pid");
  descendantFiles.push(pidFile);
  const source = `const child = require('node:child_process').spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], {stdio:'ignore'}); require('node:fs').writeFileSync(${JSON.stringify(pidFile)}, String(child.pid)); child.unref(); process.exitCode=${exitCode};`;
  return { source, pidFile };
}

function start({ cwd, source = "", command = process.execPath, timeoutMs = 8000, module = false, denyCleanup = false, denyObservation = false, cleanupRace = false, unconfirmedGroup = false }) {
  const args = [...(module ? ["--input-type=module"] : []), "-e", source];
  const input = { cwd, command, args, timeoutMs, heartbeatMs: 200, graceMs: 100 };
  const deniedCleanup = denyCleanup || cleanupRace || unconfirmedGroup ? `
    const nativeKill = process.kill.bind(process);
    process.kill = (pid, signal) => {
      if (pid < 0 && signal === 0 && ${unconfirmedGroup}) {
        throw Object.assign(new Error('simulated liveness denial'), {code:'EPERM'});
      }
      if (pid < 0 && signal === 'SIGKILL') {
        process.stderr.write('FIXTURE_SIGKILL\\n');
        if (${cleanupRace}) {
          nativeKill(pid, signal);
          throw Object.assign(new Error('simulated group disappearance'), {code:'ESRCH'});
        }
        throw Object.assign(new Error('simulated cleanup denial'), {code:'EPERM'});
      }
      return nativeKill(pid, signal);
    };` : "";
  const deniedObservation = denyObservation ? `import childProcess from 'node:child_process'; import {syncBuiltinESMExports} from 'node:module'; const nativeSpawnSync = childProcess.spawnSync; childProcess.spawnSync = (command, ...args) => { if (command === 'ps') { throw new Error('simulated observation denial'); } return nativeSpawnSync(command, ...args); }; syncBuiltinESMExports();` : "";
  const script = `import {runCheck} from ${JSON.stringify(RUNNER)}; ${deniedCleanup} ${deniedObservation} process.exitCode = await runCheck(${JSON.stringify(input)});`;
  const child = spawn(process.execPath, ["--input-type=module", "-e", script], { stdio: ["ignore", "pipe", "pipe"] });
  children.push(child);
  let stderr = "";
  child.stderr.on("data", (chunk) => {
    stderr += chunk.toString();
  });
  child.stdout.resume();
  const result = new Promise((resolve, reject) => {
    child.once("error", reject);
    child.once("close", (code) => resolve({ code, stderr }));
  });
  return { child, result };
}

function alive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    if (error.code !== "ESRCH") {
      throw error;
    }
    return false;
  }
}
