import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";

const repository = fileURLToPath(new URL("../../../../", import.meta.url));

test("native workspace rule guards execution boundaries and retains declared selected-app ports", () => {
  const root = mkdtempSync(join(tmpdir(), "xsaas-workspace-lint-"));
  const cases = [
    ["packages/saas-server/src/modules/shared.ts", 'import type {Config} from "../../../../apps/starter/config/server.ts";', true],
    ["packages/saas-server/src/composition/config.ts", 'import {config} from "@xsaas/app/config/identity.ts";', false],
    ["packages/saas-server/src/composition/catalog.ts", 'import {catalog} from "@xsaas/app/catalog/index.ts";', false],
    ["packages/saas-vinext/src/runtime/host.ts", 'export * from "@xsaas/app/host/src/app/page.tsx";', true],
    ["packages/saas-client/src/runtime/action.ts", 'export * from "@xsaas/app/generated/actions/teams.ts";', true],
    ["packages/saas-client/src/runtime/browser.ts", 'export * from "@xsaas/app/generated/browser/teams.ts";', false],
    ["packages/saas-client/src/runtime/messages.ts", 'export * from "@xsaas/app/generated/i18n/messages.ts";', false],
    ["packages/saas-client/src/runtime/query.ts", 'import {query} from "@xsaas/saas-server/modules/teams/queries.ts";', true],
    ["packages/saas-client/src/runtime/contract.ts", 'export * from "@xsaas/saas-server/contracts/browser/teams.ts";', false],
    ["packages/saas-client/src/runtime/policy.ts", 'export * from "@xsaas/saas-server/modules/identity/policy/roles.ts";', false],
    ["packages/saas-client/src/runtime/config-server.ts", 'export * from "@xsaas/app/config/server.ts";', true],
    ["packages/i18n/src/hidden-framework.ts", 'export const load=()=>import("next/headers");', true],
    ["packages/saas-admin/src/runtime/server.ts", 'import {env} from "cloudflare:workers";', true],
    ["packages/ui/src/components/product.tsx", 'import {config} from "@xsaas/app/config/identity.ts";', true],
    ["packages/ui/src/components/feature.tsx", 'import type {Session} from "@xsaas/saas-client/runtime/state/session.ts";', true],
    ["packages/ui/src/components/visual.tsx", 'export * from "@xsaas/ui/components/actions/button.tsx";', false],
    ["apps/fixture/client/src/server.ts", 'export * from "../../server/src/index.ts";', true],
    ["apps/fixture/admin/src/type.ts", 'import type {Request} from "next/server";', false],
  ];
  try {
    mkdirSync(join(root, "apps/fixture"), { recursive: true });
    writeFileSync(join(root, "apps/fixture/package.json"), JSON.stringify({ xsaas: { id: "fixture" } }));
    const service = join(root, "packages/saas-server/src/modules/teams/queries.ts");
    mkdirSync(dirname(service), { recursive: true });
    writeFileSync(service, 'import "server-only"; export const query = () => {};');
    for (const [file, code] of cases) {
      mkdirSync(dirname(join(root, file)), { recursive: true });
      writeFileSync(join(root, file), code);
    }
    const config = join(root, "oxlint.json");
    writeFileSync(config, JSON.stringify({ categories: { correctness: "off" }, jsPlugins: [join(repository, "tools/lint/oxlint/architecture/index.js")], rules: { "project/workspace-boundaries": "error" } }));
    const result = spawnSync(join(repository, "node_modules/.bin/oxlint"), ["--config", config, "--disable-nested-config", "--no-ignore", "--threads=1", "--format=json", root], { cwd: root, env: { ...process.env, XSAAS_APP: "fixture", XSAAS_WORKSPACE_ROOT: root }, encoding: "utf8", timeout: 30_000 });
    expect(result.error).toBeUndefined();
    assert.equal(result.status, 1, result.stderr + result.stdout);
    assert.notEqual(result.stdout.trim(), "", result.stderr);
    const diagnostics = JSON.parse(result.stdout).diagnostics;
    for (const [file, , rejected] of cases) {
      const reports = diagnostics.filter((item) => item.filename === file || item.filename === join(root, file));
      expect({ file, reports: reports.length }).toEqual({ file, reports: rejected ? 1 : 0 });
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}, 40_000);
