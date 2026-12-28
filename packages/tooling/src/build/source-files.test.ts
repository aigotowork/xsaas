/** @aiPurpose Pin source-scan coverage while rejecting descent into dependency and build trees. */
import fs from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test, vi } from "vitest";

import { sourceFiles } from "./source-files";

test("native source scans prune artifacts before descent and retain nested runtime and explicit Worker files", () => {
  const root = fs.mkdtempSync(path.join(tmpdir(), "source-scan-"));
  const excluded = ["node_modules", "dist", ".build", ".cache", ".wrangler", ".vinext", ".next", "tests"];
  const runtime = ["host/src/page.tsx", "host/src/nested/route.ts", "host/worker-entrypoint.ts", "server/src/service.mts"];
  for (const file of [...runtime, "host/src/generated.d.ts", "server/src/generated.d.mts", ...excluded.map((directory) => `host/src/${directory}/nested/ignored.ts`)]) {
    const absolute = path.join(root, file);
    fs.mkdirSync(path.dirname(absolute), { recursive: true });
    fs.writeFileSync(absolute, "export {};\n");
  }
  fs.symlinkSync(path.join(root, "host"), path.join(root, "server/src/host-link"), "dir");
  const readDirectory = vi.spyOn(fs, "readdirSync");
  try {
    const actual = sourceFiles({
      roots: [path.join(root, "host/src"), path.join(root, "host/worker-entrypoint.ts"), path.join(root, "server")],
      excludeDirectories: ["tests"],
    });
    expect(actual.map((file) => path.relative(root, file))).toEqual(runtime.toSorted());
    for (const [directory, options] of readDirectory.mock.calls) {
      expect(path.relative(root, String(directory)).split(path.sep).some((segment) => excluded.includes(segment))).toBe(false);
      expect(options).not.toHaveProperty("recursive", true);
    }
  } finally {
    readDirectory.mockRestore();
    fs.rmSync(root, { recursive: true, force: true });
  }
});
