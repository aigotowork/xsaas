import { spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, expect, test } from "vitest";
import { acquireLease, inheritedLease, releaseLease } from "./pool.mjs";
import { parseCheckArguments } from "./launch.mjs";
import { boundedUnitArguments } from "./worker.mjs";
import { CACHE_ENV, LEASE_ENV } from "./system.mjs";

const FIXTURE = fileURLToPath(new URL("./pool.fixture.mjs", import.meta.url));
const roots = [];
const children = [];
const groups = [];
const descendants = [];
const TEST_MS = 20_000;
const NATIVE = `import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
const cache=process.env[${JSON.stringify(CACHE_ENV)}];
const temp=process.env.TMPDIR;
mkdirSync(cache,{recursive:true});
writeFileSync(join(cache,'marker'),String(process.pid));
writeFileSync(join(temp,'marker'),String(process.pid));
const output={pid:process.pid,cwd:process.cwd(),input:readFileSync('input.txt','utf8'),cache,temp,tmp:process.env.TMP,temporary:process.env.TEMP,workers:process.env.XSAAS_CHECK_WORKERS,threads:process.env.GOMAXPROCS,rayon:process.env.RAYON_NUM_THREADS,args:process.argv.slice(2)};
if(process.argv.includes('descendant')){
  const child=spawn(process.execPath,['-e',"process.on('SIGTERM',()=>{});console.log('CHILD_READY');setInterval(()=>{},1000)"],{stdio:['ignore','pipe','inherit']});
  await once(child.stdout,'data');
  child.stdout.resume();
  output.descendant=child.pid;
}
console.log('FIXTURE:'+JSON.stringify(output));
if(process.argv.includes('hold')||process.argv.includes('descendant')){
  console.log('READY');
  if(process.argv.includes('descendant')){setInterval(()=>{},1000);}
  else{process.stdin.once('data',()=>process.stdin.destroy());}
}else{process.exitCode=process.argv.includes('fail')?7:0;}
`;

test("pool options stop at the native command boundary and cannot raise capacity", () => {
  expect(parseCheckArguments(["--unit", "--no-wait", "--wait-seconds", "5", "9", "vitest", "run", "--config", "vitest.unit.config.ts", "--help"])).toEqual({ unit: true, noWait: true, waitMs: 5000, timeoutMs: 9000, command: "vitest", args: ["run", "--config", "vitest.unit.config.ts", "--help"] });
  expect(() => parseCheckArguments(["--slots", "3", "9", "node"])).toThrow("Unknown check option");
  expect(() => parseCheckArguments(["--unit", "9", "node"])).toThrow("--unit requires");
  expect(boundedUnitArguments(["run", "--maxWorkers=9", "--minWorkers", "8"])).toEqual(["run", "--configLoader=runner", "--maxWorkers=2", "--minWorkers=2"]);
  expect(boundedUnitArguments(["run", "--maxWorkers", "1"])).toEqual(["run", "--configLoader=runner", "--maxWorkers=1"]);
  expect(boundedUnitArguments(["run", "--configLoader", "bundle", "--maxWorkers=1"])).toEqual(["run", "--configLoader=runner", "--maxWorkers=1"]);
  expect(boundedUnitArguments(["run", "--max-workers=100%"])).toEqual(["run", "--configLoader=runner", "--maxWorkers=2"]);
  expect(boundedUnitArguments(["run", "--minWorkers=8", "--max-workers=1"])).toEqual(["run", "--configLoader=runner", "--maxWorkers=1", "--minWorkers=1"]);
  expect(() => boundedUnitArguments(["run", "--minWorkers=0%"])).toThrow("Invalid native worker limit");
  expect(() => boundedUnitArguments(["run", "--max-workers=1.5"])).toThrow("Invalid native worker limit");
  expect(boundedUnitArguments(["run", "--", "--maxWorkers=9"])).toEqual(["run", "--configLoader=runner", "--maxWorkers=2", "--", "--maxWorkers=9"]);
});

afterEach(async () => {
  for (const target of [...groups.splice(0).map((group) => -group), ...descendants.splice(0)]) {
    try {
      process.kill(target, "SIGKILL");
    } catch (error) {
      if (error.code !== "ESRCH") {
        throw error;
      }
    }
  }
  for (const { child, mode } of children.splice(0)) {
    if (child.exitCode === null && child.signalCode === null) {
      child.kill(mode === "run" ? "SIGTERM" : "SIGKILL");
      await once(child, "close");
    }
  }
  for (const root of roots.splice(0)) {
    rmSync(root, { recursive: true, force: true });
  }
});

test("two real unit owners share the machine pool across worktrees; third waits FIFO", async () => {
  const root = temporary();
  const first = start({ mode: "lease", root, cwd: "/fixture/worktree-a", unit: true });
  const a = await first.event("acquired");
  const second = start({ mode: "lease", root, cwd: "/fixture/worktree-b", unit: true });
  await second.event("acquired");
  const third = start({ mode: "lease", root, cwd: "/fixture/worktree-c", unit: true });
  expect((await third.event("waiting")).line).toContain("position 1");
  expect(state(root).active).toHaveLength(2);
  first.child.send("release");
  expect((await first.result).code).toBe(0);
  const c = await third.event("acquired");
  expect(c.id).not.toBe(a.id);
  second.child.send("release");
  third.child.send("release");
  expect((await second.result).code).toBe(0);
  expect((await third.result).code).toBe(0);
  expect(state(root)).toMatchObject({ active: [], queue: [] });
}, TEST_MS);

test("lightweight units execute concurrently in one worktree with distinct state; third waits FIFO without install", async () => {
  const cwd = workspace();
  const before = sourceState(cwd);
  const root = temporary();
  const input = { mode: "run", root, cwd, unit: true, args: ["hold"], timeoutMs: 15000 };
  const first = start(input);
  const a = observation(await first.output("READY"));
  const second = start(input);
  const b = observation(await second.output("READY"));
  expect(state(root).active).toHaveLength(2);
  expect(a.cwd).toBe(realpathSync(cwd));
  expect(b.cwd).toBe(a.cwd);
  expect(a.cache).not.toBe(b.cache);
  expect(a.temp).not.toBe(b.temp);
  for (const output of [a, b]) {
    expect(output.cache).toContain(realpathSync(root) + "/runs/");
    expect(output.temp).toContain(realpathSync(root) + "/runs/");
    expect(output.tmp).toBe(output.temp);
    expect(output.temporary).toBe(output.temp);
    expect(readFileSync(join(output.cache, "marker"), "utf8")).toBe(String(output.pid));
    expect(readFileSync(join(output.temp, "marker"), "utf8")).toBe(String(output.pid));
  }
  expect(existsSync(join(cwd, "node_modules/.cache/xsaas-check.lock"))).toBe(false);
  expect(sourceState(cwd)).toEqual(before);
  const third = start(input);
  await third.error("position 1");
  expect(state(root).queue).toHaveLength(1);
  first.child.stdin.end("release");
  expect((await first.result).code).toBe(0);
  const c = observation(await third.output("READY"));
  expect(c.cache).not.toBe(a.cache);
  expect(c.cache).not.toBe(b.cache);
  expect(existsSync(a.cache)).toBe(false);
  expect(readFileSync(join(b.cache, "marker"), "utf8")).toBe(String(b.pid));
  second.child.stdin.end("release");
  third.child.stdin.end("release");
  expect((await second.result).code).toBe(0);
  expect((await third.result).code).toBe(0);
  expect(state(root)).toMatchObject({ active: [], queue: [] });
  expect(readdirSync(join(root, "runs"))).toEqual([]);
  expect(existsSync(join(cwd, "install-called"))).toBe(false);
  expect(sourceState(cwd)).toEqual(before);
}, TEST_MS);

test("lightweight worker passes its cacheDir through the real Vite unit config", async () => {
  const configFile = fileURLToPath(new URL("../../../vitest.unit.config.ts", import.meta.url));
  const cwd = workspace(`import {loadConfigFromFile,resolveConfig} from ${JSON.stringify(import.meta.resolve("vite"))};
const loader=process.argv.find(arg=>arg.startsWith('--configLoader=')).split('=')[1];
const loaded=await loadConfigFromFile({command:'serve',mode:'test'},${JSON.stringify(configFile)},process.cwd(),'silent',undefined,loader);
const config=await resolveConfig({...loaded.config,root:process.cwd(),configFile:false},'serve','test');
console.log('FIXTURE:'+JSON.stringify({cache:config.cacheDir,loader,workers:config.test.maxWorkers,args:process.argv.slice(2)}));`);
  const before = sourceState(cwd);
  const root = temporary();
  const run = start({ mode: "run", root, cwd, unit: true, args: ["run", "--configLoader=bundle", "--maxWorkers=1"], timeoutMs: 15000 });
  const result = await run.result;
  expect({ code: result.code, stderr: result.stderr }).toMatchObject({ code: 0 });
  const output = observation(result.stdout);
  expect(output.loader).toBe("runner");
  expect(output.workers).toBeGreaterThanOrEqual(1);
  expect(output.workers).toBeLessThanOrEqual(2);
  expect(output.args).toContain("--maxWorkers=1");
  const receipts = readdirSync(join(root, "results"));
  expect(receipts).toHaveLength(1);
  const id = receipts[0].replace(/\.json$/, "");
  expect(output.cache).toBe(join(realpathSync(root), "runs", id, "cache", "vitest"));
  expect(existsSync(output.cache)).toBe(false);
  expect(sourceState(cwd)).toEqual(before);
}, TEST_MS);

test("lightweight units yield both slots and the workspace lock to a queued heavy command", async () => {
  const root = temporary();
  const cwd = workspace();
  const first = start({ mode: "run", root, cwd, unit: true, args: ["hold"], timeoutMs: 15000 });
  await first.output("READY");
  const heavy = start({ mode: "run", root, cwd, args: ["-e", "console.log('HEAVY_READY');process.stdin.once('data',()=>process.stdin.destroy())"], timeoutMs: 15000 });
  await heavy.error("position 1");
  const later = start({ mode: "run", root, cwd, unit: true, args: ["hold"], timeoutMs: 15000 });
  await later.error("position 2");
  expect(state(root).active).toHaveLength(1);
  first.child.stdin.end("release");
  expect((await first.result).code).toBe(0);
  await heavy.output("HEAVY_READY");
  expect(state(root).active.map((owner) => owner.slots)).toEqual([2]);
  expect(existsSync(join(cwd, "node_modules/.cache/xsaas-check.lock"))).toBe(true);
  expect(state(root).queue).toHaveLength(1);
  heavy.child.stdin.end("release");
  expect((await heavy.result).code).toBe(0);
  await later.output("READY");
  expect(existsSync(join(cwd, "node_modules/.cache/xsaas-check.lock"))).toBe(false);
  later.child.stdin.end("release");
  expect((await later.result).code).toBe(0);
}, TEST_MS);

test("a queued heavy command blocks later units until it can own both slots", async () => {
  const root = temporary();
  const first = start({ mode: "lease", root, unit: true });
  await first.event("acquired");
  const heavy = start({ mode: "lease", root });
  await heavy.event("waiting");
  const later = start({ mode: "lease", root, unit: true });
  expect((await later.event("waiting")).line).toContain("position 2");
  expect(state(root).active).toHaveLength(1);
  first.child.send("release");
  await first.result;
  const heavyOwner = await heavy.event("acquired");
  expect(state(root).active.map((item) => item.id)).toEqual([heavyOwner.id]);
  heavy.child.send("release");
  await heavy.result;
  await later.event("acquired");
  later.child.send("release");
  await later.result;
}, TEST_MS);

test("queue cancellation, no-wait and queue timeout create no environment and preserve active owner", async () => {
  const root = temporary();
  const first = start({ mode: "lease", root });
  const active = await first.event("acquired");
  const queued = start({ mode: "lease", root, unit: true });
  await queued.event("waiting");
  queued.child.kill("SIGTERM");
  expect((await queued.result).code).toBe(143);
  for (const options of [{ noWait: true }, { waitMs: 1 }]) {
    const rejected = start({ mode: "lease", root, unit: true, ...options });
    expect((await rejected.result).code).toBe(75);
  }
  expect(existsSync(join(root, "runs"))).toBe(false);
  expect(state(root).queue).toEqual([]);
  expect(state(root).active.map((item) => item.id)).toEqual([active.id]);
  first.child.send("release");
  await first.result;
}, TEST_MS);

test("unavailable memory sampling serializes units; forged nesting and foreign cleanup fail closed", async () => {
  const root = temporary();
  const first = start({ mode: "lease", root, unit: true });
  await first.event("acquired");
  const second = start({ mode: "lease", root, unit: true, capacity: 1 });
  await second.event("waiting");
  const owner = state(root).active[0];
  expect(() => inheritedLease({ root, env: { [LEASE_ENV]: JSON.stringify({ id: owner.id, token: owner.token }) } })).toThrow("Invalid inherited");
  await expect(releaseLease({ lease: { ...owner, root }, result: { exitCode: 0 } })).rejects.toThrow("ownership changed");
  expect(state(root).active).toHaveLength(1);
  first.child.send("release");
  await first.result;
  await second.event("acquired");
  second.child.send("release");
  await second.result;
}, TEST_MS);

test.each([false, true])("a confirmed completed group releases its lease without a redundant denied kill (unit %s)", async (unit) => {
  const root = temporary();
  const run = start({ mode: "run", root, cwd: unit ? workspace() : temporary(), unit, args: unit ? [] : ["-e", ""], timeoutMs: 5000, denyCleanup: true });
  const result = await run.result;
  expect(result.code).toBe(0);
  expect(result.stderr).not.toContain("fixture cleanup denied");
  expect(state(root)).toMatchObject({ active: [], queue: [] });
  expect(readdirSync(join(root, "runs"))).toEqual([]);
  const receipt = JSON.parse(readFileSync(join(root, "results", readdirSync(join(root, "results"))[0]), "utf8"));
  expect(receipt).toMatchObject({ exitCode: 0, cleanup: "released" });
}, TEST_MS);

test.each([false, true])("cleanup denial fails a successful command and quarantines its owned directory (unit %s)", async (unit) => {
  const root = temporary();
  const source = `import {spawn} from 'node:child_process'; const child=spawn(process.execPath,['-e','setInterval(()=>{},1000)'],{stdio:'ignore'}); child.unref(); console.log('FIXTURE:'+JSON.stringify({descendant:child.pid}));`;
  const run = start({ mode: "run", root, cwd: unit ? workspace(source) : temporary(), unit, args: unit ? [] : ["--input-type=module", "-e", source], timeoutMs: 5000, denyCleanup: true });
  const result = await run.result;
  descendants.push(observation(result.stdout).descendant);
  expect(result.code).toBe(1);
  expect(result.stderr).toContain("fixture cleanup denied");
  expect(result.stderr).toContain("quarantined");
  expect(state(root).active[0].status).toBe("quarantined");
  expect(existsSync(join(root, "runs", state(root).active[0].id))).toBe(true);
}, TEST_MS);

test("a dead supervisor with a surviving owned process group stays quarantined", async () => {
  const root = temporary();
  const cwd = temporary();
  const run = start({ mode: "run", root, cwd, args: ["-e", "console.log('READY');setInterval(()=>{},1000)"], timeoutMs: 10000 });
  await run.output("READY");
  const owner = state(root).active[0];
  const group = JSON.parse(readFileSync(join(root, "runs", owner.id, "group.json"), "utf8")).group;
  groups.push(group);
  run.child.kill("SIGKILL");
  // The orphan deliberately holds stdout open; use exit rather than close here.
  await once(run.child, "exit");
  await expect(acquireLease({ root, cwd, label: "contender", noWait: true, capacity: () => ({ slots: 2 }) })).rejects.toMatchObject({ code: 75 });
  expect(state(root).active[0].status).toBe("quarantined");
  expect(existsSync(join(root, "runs", owner.id))).toBe(true);
}, TEST_MS);

test.each([["ok", 0], ["fail", 7], ["missing-entry", 1]])("lightweight unit cleans owned state on %s (exit %i)", async (mode, expected) => {
  const cwd = workspace();
  if (mode === "missing-entry") {
    unlinkSync(nativeEntry(cwd));
  }
  const before = sourceState(cwd);
  const root = temporary();
  const run = start({ mode: "run", root, cwd, unit: true, args: [mode], timeoutMs: 5000 });
  const result = await run.result;
  expect({ code: result.code, stderr: result.stderr }).toMatchObject({ code: expected });
  expect(state(root)).toMatchObject({ active: [], queue: [] });
  expect(readdirSync(join(root, "runs"))).toEqual([]);
  const receipt = JSON.parse(readFileSync(join(root, "results", readdirSync(join(root, "results"))[0]), "utf8"));
  expect(receipt).toMatchObject({ cleanup: "released", status: mode === "ok" ? "passed" : "failed", source: realpathSync(cwd), childExit: expected });
  expect(sourceState(cwd)).toEqual(before);
  expect(existsSync(join(cwd, "install-called"))).toBe(false);
  if (mode !== "missing-entry") {
    const output = observation(result.stdout);
    expect(output).toMatchObject({ cwd: realpathSync(cwd), input: "baseline", workers: "2", threads: "2", rayon: "2" });
    expect(output.args).toContain("--maxWorkers=2");
    expect(output.args).toContain("--configLoader=runner");
  }
}, TEST_MS);

test.each([["interrupt", 130], ["terminate", 143], ["timeout", 124]])("lightweight native %s reaps descendants before releasing cache/temp", async (mode, expected) => {
  const cwd = workspace();
  const root = temporary();
  const run = start({ mode: "run", root, cwd, unit: true, args: ["descendant"], timeoutMs: mode === "timeout" ? 3500 : 10000 });
  const output = observation(await run.output("READY"));
  expect(state(root).active).toHaveLength(1);
  expect(existsSync(join(cwd, "node_modules/.cache/xsaas-check.lock"))).toBe(false);
  if (mode !== "timeout") {
    run.child.kill(mode === "interrupt" ? "SIGINT" : "SIGTERM");
  }
  const result = await run.result;
  expect({ code: result.code, stderr: result.stderr }).toMatchObject({ code: expected });
  await expect.poll(() => {
    try {
      process.kill(output.descendant, 0);
      return true;
    } catch (error) {
      if (error.code !== "ESRCH") {
        throw error;
      }
      return false;
    }
  }).toBe(false);
  expect(state(root).active).toEqual([]);
  expect(readdirSync(join(root, "runs"))).toEqual([]);
  expect(existsSync(output.cache)).toBe(false);
  expect(existsSync(output.temp)).toBe(false);
}, TEST_MS);

test.each([false, true])("nested CLI composition reuses a verified lease without resetting the native outer deadline (unit %s)", async (unit) => {
  const root = temporary();
  const launcher = new URL("./launch.mjs", import.meta.url).href;
  const runner = new URL("../run.mjs", import.meta.url).href;
  const source = `import{runPooledCheck}from ${JSON.stringify(launcher)};import{runCheck}from ${JSON.stringify(runner)};process.exitCode=await runPooledCheck({root:${JSON.stringify(root)},supervise:runCheck,command:process.execPath,args:['-e','console.log("NESTED");setInterval(()=>{},1000)'],timeoutMs:1});`;
  const cwd = unit ? workspace(source) : temporary();
  const run = start({ mode: "run", root, cwd, unit, args: unit ? [] : ["--input-type=module", "-e", source], timeoutMs: 2500 });
  await run.output("NESTED");
  expect((await run.result).code).toBe(124);
  expect(state(root).active).toEqual([]);
}, TEST_MS);

test("a confirmed dead owner is recovered without touching a live owner's run directory", async () => {
  const root = temporary();
  const first = start({ mode: "lease", root, unit: true });
  const owner = await first.event("acquired");
  const directory = join(root, "runs", owner.id);
  mkdirSync(directory, { recursive: true });
  writeFileSync(join(directory, "marker"), "alive");
  const second = await acquireLease({ root, unit: true, capacity: () => ({ slots: 2 }), label: "fixture", cwd: root });
  expect(readFileSync(join(directory, "marker"), "utf8")).toBe("alive");
  await releaseLease({ lease: second, result: { exitCode: 0 } });
  first.child.kill("SIGKILL");
  await first.result;
  const recovered = await acquireLease({ root, capacity: () => ({ slots: 2 }), label: "fixture", cwd: root });
  expect(existsSync(directory)).toBe(false);
  await releaseLease({ lease: recovered, result: { exitCode: 0 } });
});

test("cleanup keeps capacity reserved while contenders can enter FIFO and cancel", async () => {
  const root = temporary();
  const first = start({ mode: "lease", root, holdCleanup: true });
  const owner = await first.event("acquired");
  const directory = join(root, "runs", owner.id);
  mkdirSync(directory, { recursive: true });
  writeFileSync(join(directory, "marker"), "owned");
  first.child.send("release");
  await first.event("cleaning");
  expect(state(root).active[0].status).toBe("cleaning");
  expect(existsSync(join(root, "mutex"))).toBe(false);
  const cancelled = start({ mode: "lease", root, unit: true });
  await cancelled.event("waiting");
  cancelled.child.kill("SIGTERM");
  expect((await cancelled.result).code).toBe(143);
  const next = start({ mode: "lease", root });
  await next.event("waiting");
  expect(state(root).active.map((item) => item.id)).toEqual([owner.id]);
  expect(state(root).queue).toHaveLength(1);
  expect(readFileSync(join(directory, "marker"), "utf8")).toBe("owned");
  first.child.send("finish-cleanup");
  expect((await first.result).code).toBe(0);
  await next.event("acquired");
  expect(existsSync(directory)).toBe(false);
  next.child.send("release");
  expect((await next.result).code).toBe(0);
}, TEST_MS);

test("cleanup deletion failure quarantines and a dead cleaning owner can be recovered", async () => {
  const root = temporary();
  const first = start({ mode: "lease", root, holdCleanup: true, failCleanup: true });
  const owner = await first.event("acquired");
  const directory = join(root, "runs", owner.id);
  mkdirSync(directory, { recursive: true });
  writeFileSync(join(directory, "marker"), "owned");
  first.child.send("release");
  await first.event("cleaning");
  first.child.send("finish-cleanup");
  expect((await first.result).code).toBe(1);
  expect(state(root).active[0].status).toBe("quarantined");
  expect(readFileSync(join(directory, "marker"), "utf8")).toBe("owned");
  const next = start({ mode: "lease", root });
  await next.event("acquired");
  expect(existsSync(directory)).toBe(false);
  next.child.send("release");
  expect((await next.result).code).toBe(0);
}, TEST_MS);

test("recovery cleanup is outside the mutex and resumes after its recovery owner dies", async () => {
  const root = temporary();
  const first = start({ mode: "lease", root });
  const owner = await first.event("acquired");
  const directory = join(root, "runs", owner.id);
  mkdirSync(directory, { recursive: true });
  writeFileSync(join(directory, "marker"), "owned");
  // Simulate the supervisor disappearing before cleanup starts.
  first.child.kill("SIGKILL");
  await first.result;
  const recovery = start({ mode: "lease", root, holdRecovery: true });
  await recovery.event("recovering");
  expect(state(root).active[0].status).toBe("recovering");
  expect(existsSync(join(root, "mutex"))).toBe(false);
  const queued = start({ mode: "lease", root });
  await queued.event("waiting");
  expect(readFileSync(join(directory, "marker"), "utf8")).toBe("owned");
  recovery.child.kill("SIGKILL");
  await recovery.result;
  await queued.event("acquired");
  expect(existsSync(directory)).toBe(false);
  expect(state(root).queue).toEqual([]);
  queued.child.send("release");
  expect((await queued.result).code).toBe(0);
}, TEST_MS);

function temporary() {
  const root = mkdtempSync(join(tmpdir(), "check-environments-"));
  roots.push(root);
  return root;
}

function workspace(native = NATIVE) {
  const cwd = temporary();
  mkdirSync(join(cwd, "node_modules", "vitest"), { recursive: true });
  mkdirSync(join(cwd, "node_modules", ".bin"));
  writeFileSync(join(cwd, "package.json"), '{"type":"module"}');
  writeFileSync(join(cwd, "input.txt"), "baseline");
  writeFileSync(join(cwd, "pnpm-lock.yaml"), "existing-lock");
  writeFileSync(join(cwd, "node_modules", ".modules.yaml"), "existing-dependencies");
  writeFileSync(nativeEntry(cwd), native);
  writeFileSync(join(cwd, "node_modules", ".bin", "pnpm"), `#!${process.execPath}\nimport {writeFileSync} from 'node:fs';writeFileSync(${JSON.stringify(join(cwd, "install-called"))}, 'unexpected install');process.exitCode=88;\n`, { mode: 0o755 });
  return cwd;
}

function nativeEntry(cwd) {
  return join(cwd, "node_modules", "vitest", "vitest.mjs");
}

function sourceState(root) {
  return readdirSync(root, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name)).map((entry) => ({ name: entry.name, value: entry.isDirectory() ? sourceState(join(root, entry.name)) : readFileSync(join(root, entry.name), "utf8") }));
}

function observation(stdout) {
  return JSON.parse(stdout.split("FIXTURE:")[1].split("\n")[0]);
}

function state(root) {
  return JSON.parse(readFileSync(join(root, "state.json"), "utf8"));
}

function start(input) {
  const env = { ...process.env, XSAAS_POOL_FIXTURE: JSON.stringify(input) };
  delete env[LEASE_ENV];
  delete env.XSAAS_CHECK_OWNER;
  const child = spawn(process.execPath, [FIXTURE], { env, stdio: ["pipe", "pipe", "pipe", "ipc"] });
  children.push({ child, mode: input.mode });
  let stdout = "";
  let stderr = "";
  const messages = [];
  child.on("message", (message) => messages.push(message));
  child.stdout.on("data", (data) => { stdout += data; });
  child.stderr.on("data", (data) => { stderr += data; });
  const result = new Promise((resolve, reject) => {
    child.once("error", reject);
    child.once("close", (code, signal) => resolve({ code, signal, stdout, stderr }));
  });
  return { child, result, async event(event) {
    for (;;) {
      const found = messages.find((message) => message.event === event);
      if (found) {
        return found;
      }
      await Promise.race([once(child, "message"), result.then((finished) => { throw new Error(`Fixture ended before ${event}: ${JSON.stringify(finished)}`); })]);
    }
  }, async output(fragment) {
    while (!stdout.includes(fragment)) {
      await Promise.race([once(child.stdout, "data"), result.then((finished) => { throw new Error(`Fixture ended before ${fragment}: ${JSON.stringify(finished)}`); })]);
    }
    return stdout;
  }, async error(fragment) {
    while (!stderr.includes(fragment)) {
      await Promise.race([once(child.stderr, "data"), result.then((finished) => { throw new Error(`Fixture ended before ${fragment}: ${JSON.stringify(finished)}`); })]);
    }
    return stderr;
  } };
}
