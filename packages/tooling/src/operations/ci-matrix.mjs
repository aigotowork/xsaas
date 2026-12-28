import { execFileSync } from "node:child_process";
import { appendFileSync, realpathSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

import { discoverApplications } from "../application/context.mjs";

const STARTER_APP_ID = "starter";
const DOCS_ONLY_EXACT_PATHS = new Set([
  ".github/ISSUE_TEMPLATE/README.md",
  ".github/PULL_REQUEST_TEMPLATE.md",
  ".github/README.md",
  ".github/workflows/README.md",
  "AGENTS.md",
  "CHANGELOG.md",
  "CONTRIBUTING.md",
  "LICENSE",
  "NOTICE",
  "README.md",
  "SECURITY.md",
  "START-HERE.md",
]);
const DOCS_ONLY_PREFIXES = [
  "docs/",
  ".github/ISSUE_TEMPLATE/",
];

/** Build deterministic GitHub Actions matrices from discovered workspace applications. */
export function buildCiMatrix({ root, applications } = {}) {
  const discovered = applications ?? discoverApplications({ root });
  const ordered = [...discovered].sort((left, right) => {
    if (left.id === STARTER_APP_ID && right.id !== STARTER_APP_ID) {
      return -1;
    }
    if (right.id === STARTER_APP_ID && left.id !== STARTER_APP_ID) {
      return 1;
    }
    return left.id.localeCompare(right.id);
  });

  const staticChecks = {
    include: ordered.map((app) => ({
      app: app.id,
      "unit-config": app.id === STARTER_APP_ID ? "vitest.unit.config.ts" : "vitest.application.config.ts",
    })),
  };

  const integrationTests = {
    app: ordered.map((app) => app.id),
  };

  const e2eTests = {
    include: ordered.flatMap((app) => {
      if (app.id === STARTER_APP_ID) {
        return [
          { app: app.id, shard: 1, shards: 2 },
          { app: app.id, shard: 2, shards: 2 },
        ];
      }
      return [{ app: app.id, shard: 1, shards: 1 }];
    }),
  };

  return { staticChecks, integrationTests, e2eTests };
}

/** Return true only when every changed path is documentation or community metadata. */
export function isDocsOnlyChange({ files } = {}) {
  if (!Array.isArray(files) || files.length === 0) {
    return false;
  }
  return files.every((entry) => isDocsOnlyPath(entry));
}

function isDocsOnlyPath(filePath) {
  if (typeof filePath !== "string") {
    return false;
  }
  const normalized = filePath.trim().replaceAll("\\", "/").replace(/^\.\//, "");
  if (normalized.length === 0) {
    return false;
  }
  if (DOCS_ONLY_EXACT_PATHS.has(normalized)) {
    return true;
  }
  return DOCS_ONLY_PREFIXES.some((prefix) => normalized.startsWith(prefix));
}

function detectDocsOnlyFromGit({ env }) {
  if (env.GITHUB_EVENT_NAME !== "pull_request") {
    return false;
  }
  const baseSha = env.GITHUB_BASE_SHA?.trim();
  const headSha = env.GITHUB_HEAD_SHA?.trim();
  if (!baseSha || !headSha) {
    return false;
  }
  try {
    const diffOutput = execFileSync("git", ["diff", "--name-only", `${baseSha}...${headSha}`], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
    const files = diffOutput.split(/\r?\n/).filter((line) => line.length > 0);
    return isDocsOnlyChange({ files });
  } catch {
    return false;
  }
}

function writeGithubOutputs({ outputPath, outputs }) {
  if (!outputPath) {
    throw new Error("GITHUB_OUTPUT must be set when running with --github.");
  }
  for (const [name, value] of Object.entries(outputs)) {
    if (/[\r\n]/.test(value)) {
      throw new Error(`CI matrix output ${name} must be a single line.`);
    }
    appendFileSync(outputPath, `${name}=${value}\n`);
  }
}

function isMainModule() {
  if (!process.argv[1]) {
    return false;
  }
  try {
    return pathToFileURL(realpathSync(process.argv[1])).href === import.meta.url;
  } catch {
    return pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;
  }
}

if (isMainModule()) {
  const { values } = parseArgs({
    args: process.argv.slice(2),
    options: {
      github: { type: "boolean", default: false },
    },
  });
  const matrix = buildCiMatrix();
  const docsOnly = detectDocsOnlyFromGit({ env: process.env });
  if (values.github) {
    writeGithubOutputs({
      outputPath: process.env.GITHUB_OUTPUT,
      outputs: {
        "static-matrix": JSON.stringify(matrix.staticChecks),
        "integration-matrix": JSON.stringify(matrix.integrationTests),
        "e2e-matrix": JSON.stringify(matrix.e2eTests),
        "docs-only": String(docsOnly),
      },
    });
  }
  console.log(JSON.stringify({ ...matrix, docsOnly }, null, 2));
}
