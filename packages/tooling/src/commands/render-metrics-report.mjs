import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

import { renderDocument } from "../../../../tools/metrics-report/document.mjs";
import { METRIC_FIELDS, ttfbKey } from "../../../../tools/metrics-report/metric-fields.mjs";
import { metricsHistoryPath } from "../utils/metrics.mjs";
import { resolveApplicationContext } from "../application/context.mjs";

const application = resolveApplicationContext();
const historyPath = metricsHistoryPath({ context: application });
const METRICS_DIR = path.dirname(historyPath);
const REPORT_SUFFIX = "metrics-report";
const SHORT_SHA_LENGTH = 5;

/**
 * Metrics only record a 5-char sha, so titles are resolved by prefix from local history.
 * A prefix shared by two commits resolves to nothing rather than to the wrong title.
 */
function readCommitSubjects() {
  let log = "";
  try {
    log = execFileSync("git", ["log", "--all", "--format=%H%x09%s"], {
      encoding: "utf8",
      cwd: application.repoRoot,
      maxBuffer: 64 * 1024 * 1024,
      stdio: ["ignore", "pipe", "ignore"],
    });
  } catch {
    return new Map();
  }

  const subjects = new Map();
  const ambiguous = new Set();
  for (const line of log.split("\n")) {
    const [sha, subject] = line.split("\t");
    if (!sha || !subject) {
      continue;
    }
    const prefix = sha.slice(0, SHORT_SHA_LENGTH);
    if (subjects.has(prefix) && subjects.get(prefix) !== subject) {
      ambiguous.add(prefix);
    } else {
      subjects.set(prefix, subject);
    }
  }
  for (const prefix of ambiguous) {
    subjects.delete(prefix);
  }
  return subjects;
}

function readHistory(subjects) {
  if (!fs.existsSync(historyPath)) {
    return [];
  }

  return fs
    .readFileSync(historyPath, "utf8")
    .split("\n")
    .filter((line) => line.trim().length > 0)
    .map((line) => JSON.parse(line))
    .map((entry) => {
      const commitSha = entry.commitSha ?? "";
      const row = {
        t: Date.parse(entry.timestamp),
        commitSha,
        commitSubject: subjects.get(commitSha) ?? "",
        runNumber: entry.runNumber ?? "",
        branch: entry.branch ?? "",
      };
      for (const field of METRIC_FIELDS) {
        if (typeof entry[field] === "number" && Number.isFinite(entry[field])) {
          row[field] = entry[field];
        }
      }
      return row;
    })
    .filter((row) => Number.isFinite(row.t))
    .sort((a, b) => a.t - b.t);
}

const outputPath =
  process.argv[2] ?? path.join(METRICS_DIR, `${application.projectName}-${REPORT_SUFFIX}.html`);
const history = readHistory(readCommitSubjects());

if (history.length === 0) {
  throw new Error(`No metrics history found in ${METRICS_DIR}/. Deploy at least once first.`);
}

fs.mkdirSync(path.dirname(outputPath), { recursive: true });
fs.writeFileSync(outputPath, renderDocument({ data: history, metricsDirectory: METRICS_DIR }));

const withStartup = history.filter((row) => typeof row.startupActiveMs === "number").length;
const withTtfb = history.filter(
  (row) => typeof row[ttfbKey({ route: "home", phase: "Warm" })] === "number"
).length;

console.log(
  `Wrote ${outputPath} (${history.length} deploys, ${withStartup} with startup profiles, ${withTtfb} with TTFB).`
);
