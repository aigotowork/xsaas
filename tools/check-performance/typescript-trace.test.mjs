import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, test } from "vitest";
import { summarizeTypeScriptTrace } from "./typescript-trace.mjs";

const directories = [];
afterEach(async () => {
  for (const directory of directories.splice(0)) {
    await rm(directory, { recursive: true, force: true });
  }
});

test("isolated synthetic trace separates threads, nested expressions and type relations", async () => {
  const file = await trace([
    { ph: "B", cat: "check", ts: 0, name: "checkSourceFile", args: { path: "/missing/one.ts" } },
    { ph: "B", cat: "check", ts: 1000, name: "checkExpression", args: { pos: 2, end: 8 } },
    { tid: 2, ph: "X", cat: "check", ts: 2000, dur: 3000, name: "checkSourceFile", args: { path: "/missing/two.ts" } },
    { ph: "X", cat: "checkTypes", ts: 3000, dur: 2000, name: "structuredTypeRelatedTo", args: { sourceId: 3, targetId: 4 } },
    { ph: "E", cat: "check", ts: 6000, name: "checkExpression" },
    { ph: "E", cat: "check", ts: 8000, name: "checkSourceFile" },
  ]);
  const report = await summarizeTypeScriptTrace(file);
  expect(report).toMatchObject({ closed: true, truncatedTail: false, unmatchedEnds: 0, activeChecks: [] });
  expect(report.slowFiles.map((row) => row.durationMs)).toEqual([8, 3]);
  expect(report.slowExpressions[0]).toMatchObject({ path: "/missing/one.ts", durationMs: 5, args: { pos: 2, end: 8 } });
  expect(report.slowRelations[0]).toMatchObject({ durationMs: 2, args: { sourceId: 3, targetId: 4 } });
});

test("interrupted trace keeps unfinished calls as lower bounds and accepts only a truncated tail", async () => {
  const file = await trace([
    { ph: "B", cat: "check", ts: 1000, name: "checkSourceFile", args: { path: "/missing/active.ts" } },
    { ph: "B", cat: "check", ts: 2000, name: "checkExpression", args: { pos: 1, end: 4 } },
    { tid: 2, ph: "X", cat: "check", ts: 3000, dur: 7000, name: "checkSourceFile", args: { path: "/missing/finished.ts" } },
  ], '{"pid":1,"tid":1,"ph":"X"');
  expect(await summarizeTypeScriptTrace(file)).toMatchObject({
    closed: false, truncatedTail: true, observedThroughMs: 10,
    activeChecks: [
      { name: "checkSourceFile", lowerBoundMs: 9, path: "/missing/active.ts" },
      { name: "checkExpression", lowerBoundMs: 8, path: "/missing/active.ts" },
    ],
  });
  await writeFile(file, '[\n{"pid":1,"tid":1,"ph":"B","ts":1,"name":"x"},\nbroken\n]\n');
  await expect(summarizeTypeScriptTrace(file)).rejects.toThrow("Malformed trace event");
});

test("repeated checks stay visible and missing ends are not presented as completed work", async () => {
  const file = await trace([
    { ph: "X", cat: "check", ts: 0, dur: 5000, name: "checkSourceFile", args: { path: "/missing/repeated.ts" } },
    { tid: 2, ph: "X", cat: "check", ts: 2000, dur: 6000, name: "checkSourceFile", args: { path: "/missing/repeated.ts" } },
    { ph: "E", cat: "check", ts: 10000, name: "neverStarted" },
  ]);
  expect(await summarizeTypeScriptTrace(file)).toMatchObject({
    unmatchedEnds: 1, repeatedFileChecks: [{ path: "/missing/repeated.ts", count: 2 }],
  });
});

test.each([null, {}, { ts: "1", ph: "B" }, { ts: 1, ph: 2 }])("rejects an invalid complete event instead of treating it as a truncated tail: %j", async (event) => {
  const file = await trace([]);
  await writeFile(file, `[\n${JSON.stringify(event)}\n]\n`);
  await expect(summarizeTypeScriptTrace(file)).rejects.toThrow("Expected a native TypeScript trace event");
});

async function trace(events, tail) {
  const root = await mkdtemp(join(tmpdir(), "typescript-observation-"));
  directories.push(root);
  const file = join(root, "trace.json");
  const rows = events.map((event) => JSON.stringify({ pid: 1, tid: 1, ...event }));
  await writeFile(file, `[\n${rows.join(",\n")}${tail ? `,\n${tail}` : "\n]"}`);
  return file;
}
