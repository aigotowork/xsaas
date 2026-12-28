/** @aiPurpose Prove selected source reachability across value, type-only and dynamic imports using the native compiler. */
import { fileURLToPath } from "node:url";
import { join, relative } from "node:path";
import { API } from "typescript/sync";
import { expect, test } from "vitest";

const repositoryRoot = fileURLToPath(new URL("../../../../", import.meta.url));
const SOURCE_GRAPH_TIMEOUT_MS = 15_000;
const optionalSources = [
  "packages/saas-server/src/composition/identity/index.ts",
  "packages/saas-server/src/composition/identity/session-lifecycle.ts",
  "packages/saas-server/src/composition/billing/application.ts",
  "packages/saas-cloudflare/src/runtime/kv-api-key.ts",
  "packages/saas-cloudflare/src/runtime/kv-oauth-grant.ts",
  "packages/saas-cloudflare/src/runtime/kv-principal-purge.ts",
  "packages/saas-server/src/modules/api-keys/api-keys.ts",
  "packages/saas-server/src/modules/oauth/maintenance.ts",
  "packages/saas-server/src/modules/cms/factory.ts",
  "packages/saas-server/src/modules/email/service.ts",
  "packages/saas-server/src/modules/email/outbound/templates.tsx",
  "packages/saas-server/src/modules/billing/subscriptions/prices.ts",
  "packages/saas-server/src/modules/administration/team-billing-admin/service.ts",
  "packages/saas-server/src/modules/administration/team-billing-admin/contracts.ts",
  "packages/saas-server/src/modules/teams/service.ts",
  "packages/saas-server/src/modules/account/profile.ts",
  "packages/saas-server/src/modules/identity/auth/response.ts",
] as const;

test("Example owns a closed password/workspace/Admin graph while Starter retains the full capabilities", () => {
  const api = new API();
  try {
    const example = sourceClosure({ api, app: "example" });
    const starter = sourceClosure({ api, app: "starter" });
    for (const implementation of optionalSources) {
      expect(example.has(implementation), `Example imports unselected ${implementation}`).toBe(false);
      expect(starter.has(implementation), `Starter lost ${implementation}`).toBe(true);
    }
    for (const implementation of [
      "packages/saas-server/src/composition/identity/current-session.ts",
      "packages/saas-server/src/modules/identity/sessions/selection.ts",
      "packages/saas-server/src/modules/teams/caller.ts",
      "packages/saas-server/src/modules/identity/auth/password-response.ts",
      "packages/saas-server/src/modules/billing/subscriptions/model.ts",
      "packages/saas-server/src/contracts/browser/workspace-selection.ts",
      "packages/saas-admin/src/app.tsx",
    ]) {
      expect(example.has(implementation), `Example lost required ${implementation}`).toBe(true);
    }
    expect(Array.from(example).some((path) => path.startsWith("apps/starter/"))).toBe(false);
    for (const catalog of ["plans", "addons"]) {
      expect(example.has(`apps/example/config/constants/${catalog}.ts`)).toBe(false);
      expect(starter.has(`apps/starter/config/constants/${catalog}.ts`)).toBe(true);
    }
  } finally {
    api.close();
  }
}, SOURCE_GRAPH_TIMEOUT_MS);

function sourceClosure({ api, app }: { api: API; app: "example" | "starter" }): Set<string> {
  const config = api.parseConfigFile(join(repositoryRoot, "apps", app, "tsconfig.json"));
  expect(config.errors).toEqual([]);
  const program = api.createProgram(config.fileNames, config.options);
  try {
    return new Set(program.getSourceFileNames().map((file) => relative(repositoryRoot, file).replaceAll("\\", "/")));
  } finally {
    program.dispose();
  }
}
