import assert from "node:assert/strict";
/** @aiPurpose Verify actual Notifications entry reachability with the installed Vinext browser validator and Vite bundling. */
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";

const OWNER_DIRECTORY = fileURLToPath(new URL(".", import.meta.url));
const REPOSITORY = path.resolve(OWNER_DIRECTORY, "../../../../..");
const CLI_TIMEOUT_MS = 30000;

it("keeps real server implementations out of a browser bundle while public type imports erase", () => {
  const root = mkdtempSync(path.join(OWNER_DIRECTORY, ".probe-zitire-vinext-"));
  try {
    const result = spawnSync(process.execPath, ["--input-type=module"], {
      cwd: REPOSITORY,
      encoding: "utf8",
      timeout: CLI_TIMEOUT_MS,
      input: `
        import { mkdirSync, writeFileSync } from "node:fs";
        import path from "node:path";
        import vinext from "vinext";
        import { build, resolveConfig } from "vite";
        const root = ${JSON.stringify(root)};
        mkdirSync(path.join(root, "app"));
        const resolved = await resolveConfig({ configFile: false, root, envDir: false,
          cacheDir: path.join(root, "cache"), plugins: [vinext({ rsc: false, react: false, nextConfig: {} })] }, "build");
        const validator = resolved.plugins.find((plugin) => plugin.name === "vinext:validate-server-only-client-imports");
        if (!validator) { throw new Error("Installed Vinext browser validator missing"); }
        const index = path.resolve("packages/saas-server/src/modules/notifications/index.ts");
        const repo = path.resolve("packages/saas-server/src/modules/notifications/repository/index.ts");
        const model = path.resolve("packages/saas-server/src/modules/notifications/model/index.ts");
        const results = {};
        for (const kind of ["type", "runtime", "repoType", "repoRuntime", "modelType"]) {
          const entry = path.join(root, kind + ".ts");
          writeFileSync(entry, kind === "type"
            ? 'import type { NotificationCommand } from ' + JSON.stringify(index) + '; export const command: NotificationCommand | null = null;'
            : kind === "repoType" ? 'import type { NotificationRepo } from ' + JSON.stringify(repo) + '; export const repo: NotificationRepo | null = null;'
            : kind === "modelType" ? 'import type { Publication } from ' + JSON.stringify(model) + '; export const publication: Publication | null = null;'
            : kind === "repoRuntime" ? 'import { createNotificationRepo } from ' + JSON.stringify(repo) + '; export const create = createNotificationRepo;'
            : 'import { createNotificationService } from ' + JSON.stringify(index) + '; export const count = createNotificationService;');
          try {
            await build({ configFile: false, root, envDir: false, logLevel: "silent", plugins: [validator],
              build: { write: false, minify: false, lib: { entry, formats: ["es"] },
                rolldownOptions: { external: (id) => !id.startsWith(".") && !path.isAbsolute(id) } } });
            results[kind] = "accepted";
          } catch (error) { results[kind] = error.message; }
        }
        process.stdout.write(JSON.stringify(results));
      `,
    });
    assert.equal(result.error, undefined, result.stderr);
    assert.equal(result.status, 0, result.stdout + result.stderr);
    const output = JSON.parse(result.stdout);
    expect(output.type).toBe("accepted");
    expect(output.repoType).toBe("accepted");
    expect(output.modelType).toBe("accepted");
    expect(output.repoRuntime).toContain('depends on "server-only"');
    expect(output.repoRuntime).toContain("packages/saas-server/src/modules/notifications/repository/");
    expect(output.runtime).toContain('plugin vinext:validate-server-only-client-imports');
    expect(output.runtime).toContain('depends on "server-only"');
    expect(output.runtime).toContain("packages/saas-server/src/modules/notifications/");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}, CLI_TIMEOUT_MS);
