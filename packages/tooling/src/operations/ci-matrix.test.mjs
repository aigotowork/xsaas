import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";

import { discoverApplications } from "../application/context.mjs";
import { buildCiMatrix, isDocsOnlyChange } from "./ci-matrix.mjs";

const CLI_PATH = fileURLToPath(new URL("./ci-matrix.mjs", import.meta.url));

describe("buildCiMatrix", () => {
  test("discovers all workspace applications with starter first and exact matrix shapes", () => {
    const discoveredIds = discoverApplications().map(({ id }) => id);
    const expectedOrder = [
      "starter",
      ...discoveredIds.filter((id) => id !== "starter").sort((left, right) => left.localeCompare(right)),
    ];

    const matrix = buildCiMatrix();

    expect(matrix.staticChecks).toEqual({
      include: expectedOrder.map((app) => ({
        app,
        "unit-config": app === "starter" ? "vitest.unit.config.ts" : "vitest.application.config.ts",
      })),
    });
    expect(matrix.integrationTests).toEqual({
      app: expectedOrder,
    });
    expect(matrix.e2eTests).toEqual({
      include: expectedOrder.flatMap((app) => (
        app === "starter"
          ? [{ app, shard: 1, shards: 2 }, { app, shard: 2, shards: 2 }]
          : [{ app, shard: 1, shards: 1 }]
      )),
    });
  });

  test("includes a newly added synthetic application in all three matrices", () => {
    const tempRoot = mkdtempSync(path.join(os.tmpdir(), "xsaas-ci-matrix-"));
    try {
      for (const appId of ["zeta", "starter", "alpha"]) {
        const appDir = path.join(tempRoot, "apps", appId);
        mkdirSync(appDir, { recursive: true });
        writeFileSync(
          path.join(appDir, "package.json"),
          JSON.stringify({
            name: `@xsaas/${appId}`,
            xsaas: { id: appId },
          }),
        );
      }

      const matrix = buildCiMatrix({ root: tempRoot });

      expect(matrix.staticChecks.include).toEqual([
        { app: "starter", "unit-config": "vitest.unit.config.ts" },
        { app: "alpha", "unit-config": "vitest.application.config.ts" },
        { app: "zeta", "unit-config": "vitest.application.config.ts" },
      ]);
      expect(matrix.integrationTests.app).toEqual(["starter", "alpha", "zeta"]);
      expect(matrix.e2eTests.include).toEqual([
        { app: "starter", shard: 1, shards: 2 },
        { app: "starter", shard: 2, shards: 2 },
        { app: "alpha", shard: 1, shards: 1 },
        { app: "zeta", shard: 1, shards: 1 },
      ]);
    } finally {
      rmSync(tempRoot, { recursive: true, force: true });
    }
  });
});

describe("isDocsOnlyChange", () => {
  test("returns true only for explicitly allowlisted docs and community metadata", () => {
    expect(isDocsOnlyChange({
      files: [
        "README.md",
        "START-HERE.md",
        "AGENTS.md",
        "docs/getting-started/production.md",
        "docs/images/architecture.png",
        ".github/ISSUE_TEMPLATE/bug_report.yml",
        ".github/PULL_REQUEST_TEMPLATE.md",
        ".github/workflows/README.md",
        "CHANGELOG.md",
        "SECURITY.md",
        "CONTRIBUTING.md",
        "LICENSE",
        "./docs/development/upgrading.md",
      ],
    })).toBe(true);
  });

  test("returns false for empty lists, codegen/content markdown, workflows, scripts, and config files", () => {
    expect(isDocsOnlyChange({ files: [] })).toBe(false);
    expect(isDocsOnlyChange({ files: ["README.md", "packages/tooling/src/operations/ci-matrix.mjs"] })).toBe(false);
    expect(isDocsOnlyChange({ files: ["packages/tooling/src/codegen/api-clients/sdk-readme.md"] })).toBe(false);
    expect(isDocsOnlyChange({ files: ["apps/starter/content/blog/en/post.md"] })).toBe(false);
    expect(isDocsOnlyChange({ files: [".github/workflows/deploy.yml"] })).toBe(false);
    expect(isDocsOnlyChange({ files: ["package.json"] })).toBe(false);
    expect(isDocsOnlyChange({ files: ["apps/starter/config/constants.ts"] })).toBe(false);
  });
});

describe("ci-matrix CLI --github", () => {
  test("writes valid single-line JSON outputs to GITHUB_OUTPUT and prints summary JSON", () => {
    const tempDir = mkdtempSync(path.join(os.tmpdir(), "xsaas-ci-matrix-cli-"));
    const outputFile = path.join(tempDir, "github-output.txt");
    writeFileSync(outputFile, "");
    try {
      const stdout = execFileSync(process.execPath, [CLI_PATH, "--github"], {
        encoding: "utf8",
        env: {
          ...process.env,
          GITHUB_OUTPUT: outputFile,
          GITHUB_EVENT_NAME: "push",
          GITHUB_BASE_SHA: "",
          GITHUB_HEAD_SHA: "",
        },
      });

      const summary = JSON.parse(stdout);
      const expected = buildCiMatrix();
      expect(summary).toEqual({ ...expected, docsOnly: false });

      const lines = readFileSync(outputFile, "utf8").trim().split("\n");
      expect(lines).toHaveLength(4);

      const parsed = Object.fromEntries(
        lines.map((line) => {
          const separator = line.indexOf("=");
          return [line.slice(0, separator), line.slice(separator + 1)];
        }),
      );
      expect(JSON.parse(parsed["static-matrix"])).toEqual(expected.staticChecks);
      expect(JSON.parse(parsed["integration-matrix"])).toEqual(expected.integrationTests);
      expect(JSON.parse(parsed["e2e-matrix"])).toEqual(expected.e2eTests);
      expect(parsed["docs-only"]).toBe("false");
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });
});
