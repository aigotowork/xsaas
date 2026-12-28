import { createReadStream } from "node:fs";
import { readFile } from "node:fs/promises";
import { createInterface } from "node:readline";
import { pathToFileURL } from "node:url";

const RESULT_LIMIT = 30;

/** Summarize native TypeScript traces, including an interrupted final event. */
export async function summarizeTypeScriptTrace(file) {
  const stacks = new Map();
  const files = new Map();
  const slowFiles = [];
  const slowExpressions = [];
  const slowRelations = [];
  let events = 0;
  let lastTimestamp = 0;
  const format = { closed: false, truncatedTail: false };
  let unmatchedEnds = 0;

  function complete({ event, end, parentPath }) {
    const durationMs = (end - event.ts) / 1000;
    const row = { name: event.name, durationMs, thread: `${event.pid}:${event.tid}`, path: event.args?.path ?? parentPath, args: event.args };
    if (event.name === "checkSourceFile") {
      const count = files.get(row.path) ?? 0;
      files.set(row.path, count + 1);
      retain({ rows: slowFiles, row });
    } else if (event.cat === "check" && row.path) {
      retain({ rows: slowExpressions, row });
    } else if (event.cat === "checkTypes") {
      retain({ rows: slowRelations, row });
    }
  }

  for await (const event of readTraceEvents({ file, format })) {
    events++;
    lastTimestamp = Math.max(lastTimestamp, event.ts + (event.dur ?? 0));
    const key = `${event.pid}:${event.tid}`;
    const stack = stacks.get(key) ?? [];
    stacks.set(key, stack);
    if (event.ph === "B") {
      stack.push(event);
    } else if (event.ph === "E") {
      const index = event.name ? stack.findLastIndex((item) => item.name === event.name) : stack.length - 1;
      if (index < 0) {
        unmatchedEnds++;
        continue;
      }
      const [start] = stack.splice(index, 1);
      complete({ event: start, end: event.ts, parentPath: stack.findLast((item) => item.args?.path)?.args.path });
    } else if (event.ph === "X") {
      complete({ event, end: event.ts + (event.dur ?? 0), parentPath: stack.findLast((item) => item.args?.path)?.args.path });
    }
  }
  if (!events) {
    throw new Error("No TypeScript trace events found.");
  }
  const activeChecks = [...stacks.values()].flatMap((stack) => stack.flatMap((event, index) => {
    if (event.cat !== "check" && event.cat !== "checkTypes") {
      return [];
    }
    const path = event.args?.path ?? stack.slice(0, index).findLast((parent) => parent.args?.path)?.args.path;
    return [{ name: event.name, path, thread: `${event.pid}:${event.tid}`, lowerBoundMs: (lastTimestamp - event.ts) / 1000, args: event.args }];
  }))
    .sort((left, right) => right.lowerBoundMs - left.lowerBoundMs);
  await addSourceLocations([...slowFiles, ...slowExpressions, ...activeChecks]);
  return {
    file, events, ...format, unmatchedEnds, observedThroughMs: lastTimestamp / 1000,
    slowFiles, slowExpressions, slowRelations, activeChecks,
    repeatedFileChecks: [...files].filter(([, count]) => count > 1).map(([path, count]) => ({ path, count })),
  };
}

async function* readTraceEvents({ file, format }) {
  const lines = createInterface({ input: createReadStream(file), crlfDelay: Infinity });
  for await (const raw of lines) {
    const line = raw.trim().replace(/,$/u, "");
    if (!line || line === "[") {
      continue;
    }
    if (format.truncatedTail) {
      throw new Error("Malformed trace event before the end of the file.");
    }
    if (line === "]") {
      format.closed = true;
      continue;
    }
    try {
      yield parseTraceEvent(line);
    } catch (error) {
      if (!(error instanceof SyntaxError)) {
        throw error;
      }
      format.truncatedTail = true;
    }
  }
}

function parseTraceEvent(line) {
  const event = JSON.parse(line);
  if (!event || typeof event.ts !== "number" || typeof event.ph !== "string") {
    throw new Error("Expected a native TypeScript trace event per line.");
  }
  return event;
}

async function addSourceLocations(rows) {
  const sources = new Map();
  for (const row of rows) {
    if (row.path && typeof row.args?.pos === "number") {
      try {
        if (!sources.has(row.path)) {
          sources.set(row.path, readFile(row.path, "utf8"));
        }
        const source = await sources.get(row.path);
        row.line = source.slice(0, row.args.pos).split("\n").length;
      } catch (error) {
        if (error.code !== "ENOENT") {
          throw error;
        }
      }
    }
  }
}

function retain({ rows, row }) {
  if (rows.length < RESULT_LIMIT || row.durationMs > rows.at(-1).durationMs) {
    rows.push(row);
    rows.sort((left, right) => right.durationMs - left.durationMs);
    rows.length = Math.min(rows.length, RESULT_LIMIT);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [file, ...extra] = process.argv.slice(2);
  if (!file || file === "--help" || extra.length) {
    process.stdout.write("Usage: node tools/check-performance/typescript-trace.mjs TRACE_JSON\nSummarize completed and interrupted TypeScript checks as JSON; see tools/check-performance/README.md.\n");
    process.exitCode = file === "--help" ? 0 : 2;
  } else {
    process.stdout.write(`${JSON.stringify(await summarizeTypeScriptTrace(file), null, 2)}\n`);
  }
}
