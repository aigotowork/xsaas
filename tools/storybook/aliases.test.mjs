import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { join } from "node:path";
import { discoverApplications, resolveApplicationContext, resolveSourceSpecifier } from "../../packages/tooling/src/application/context.mjs";
import { repositoryEnvironment } from "../../packages/tooling/src/application/launcher.mjs";
import { createStorybookAliases } from "./aliases.ts";

const application = resolveApplicationContext();
const { aliases, resolveStorybookEffect } = createStorybookAliases({
  resolveSource: ({ specifier }) => resolveSourceSpecifier({ specifier, context: application }),
});
const storybookAliases = aliases();

await test("the alias definition imports without an application or its resolver preload", () => {
  const result = spawnSync(process.execPath, ["--input-type=module", "-e", `
    import assert from "node:assert/strict";
    const { createStorybookAliases } = await import(${JSON.stringify(new URL("./aliases.ts", import.meta.url).href)});
    const relation = createStorybookAliases({ resolveSource: () => undefined });
    assert.equal(process.env.XSAAS_APP, undefined);
    assert.equal(relation.resolveStorybookAlias({ source: "@xsaas/app/generated/browser/teams.ts", importer: "/neutral.ts" }), null);
    assert.equal(relation.resolveStorybookEffect({ source: "./google-tag", importer: "/neutral.ts" }), null);
  `], { env: repositoryEnvironment({ root: application.repoRoot }), encoding: "utf8", timeout: 10000 });
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stdout + result.stderr);
});

await test("explicit application projections remain independent in either instantiation order", () => {
  const contexts = discoverApplications({ root: application.repoRoot });
  assert.ok(contexts.length >= 2);
  for (const ordered of [contexts, contexts.toReversed()]) {
    const relations = ordered.map((context) => ({ context, relation: createStorybookAliases({
      resolveSource: ({ specifier }) => resolveSourceSpecifier({ specifier, context }),
    }) }));
    for (const { context, relation } of relations) {
      const importer = join(context.hostRoot, "src/app/[locale]/_components/runtime/analytics/browser/collector-runtime.ts");
      const expected = fileURLToPath(new URL("./mocks/google-tag.ts", import.meta.url));
      assert.equal(relation.resolveStorybookEffect({ source: "./google-tag", importer }), expected);
      for (const other of ordered.filter((candidate) => candidate.id !== context.id)) {
        const foreign = join(other.hostRoot, "src/app/[locale]/_components/runtime/analytics/browser/collector-runtime.ts");
        assert.equal(relation.resolveStorybookEffect({ source: "./google-tag", importer: foreign }), null);
      }
    }
  }
});

await test("server Actions and external adapters resolve to existing preview modules", () => {
  const actionDomains = ["api-keys", "teams", "workspaces", "notifications", "identity", "analytics-context", "cms", "content", "preferences", "admin-billing", "admin-promotions", "admin-teams", "billing", "administration", "admin-identity", "admin-blocked-emails", "notification-admin", "mail-compose", "mail-admin"];
  for (const source of [...actionDomains.flatMap((domain) => ["actions", "browser"].map((surface) => `@xsaas/app/generated/${surface}/${domain}.ts`)), "@xsaas/saas-server/composition/identity/index.ts", "@xsaas/saas-server/composition/identity/native-identity.ts", "@xsaas/saas-server/composition/analytics/commerce.ts", "@xsaas/saas-server/modules/identity/auth/client.ts", "@xsaas/saas-vinext/i18n/server.ts", "@xsaas/saas-server/runtime/utils/stats.ts", "@marsidev/react-turnstile", "@prisma/studio-core/data/bff"]) {
    const matches = storybookAliases.filter(({ find }) => find instanceof RegExp && find.test(source));
    assert.equal(matches.length, 1, source);
    assert.ok(existsSync(matches[0].replacement), source);
  }
});

await test("unassigned Actions, subpaths and application providers retain their production resolution", () => {
  for (const source of ["@xsaas/app/generated/actions/profile.ts", "@xsaas/app/generated/actions/teams/other", "@xsaas/app/generated/browser/profile.ts", "@xsaas/app/generated/browser/workspaces/other.ts", "@xsaas/saas-server/composition/identity/other", "@xsaas/saas-server/composition/teams/administration.ts", "@xsaas/saas-server/composition/teams/administration/other", "@xsaas/saas-server/composition/analytics/index.ts", "@xsaas/saas-server/composition/analytics/commerce/other", "@xsaas/saas-server/modules/identity/auth/client/other", "@xsaas/saas-vinext/utils/auth.ts", "@xsaas/i18n/client.ts", "@prisma/studio-core/ui", "@prisma/studio-core/data/sqlite-core"]) {
    assert.ok(storybookAliases.every(({ find }) => !(find instanceof RegExp) || !find.test(source)), source);
  }
});

await test("former server-read factories retain native resolution after component HTTP migration", () => {
  const importer = fileURLToPath(new URL(import.meta.resolve("@xsaas/saas-admin/features/_components/teams/team-sections.tsx")));
  const authPath = fileURLToPath(new URL(import.meta.resolve("@xsaas/saas-vinext/utils/auth.ts")));
  for (const source of ["@xsaas/saas-vinext/utils/auth.ts", authPath, `${authPath}.ts`]) {
    assert.equal(resolveStorybookEffect({ source, importer: `${importer}?v=1` }), null);
    assert.equal(resolveStorybookEffect({ source, importer: importer.replace("team-sections.tsx", "team-members-table.tsx") }), null);
    assert.equal(resolveStorybookEffect({ source }), null);
  }
  assert.equal(resolveStorybookEffect({ source: "@/utils/auth/other", importer }), null);
});

await test("only the exact analytics transport is replaced for relative imports", () => {
  const importer = join(application.hostRoot, "src/app/[locale]/_components/runtime/analytics/browser/collector-runtime.ts");
  const expected = fileURLToPath(new URL("./mocks/google-tag.ts", import.meta.url));
  assert.equal(resolveStorybookEffect({ source: "./google-tag", importer }), expected);
  assert.equal(resolveStorybookEffect({ source: "./google-tag.ts", importer: `${importer}?v=1` }), expected);
  assert.equal(resolveStorybookEffect({ source: "./google-tag", importer: fileURLToPath(new URL("../src/lib/unrelated.ts", import.meta.url)) }), null);
  assert.equal(resolveStorybookEffect({ source: "./collector-runtime", importer }), null);
  assert.equal(resolveStorybookEffect({ source: "./google-tag" }), null);
});

await test("composite read fixtures remain confined to their exact component importers", () => {
  const source = "@xsaas/app/generated/browser/client.ts";
  const absolute = fileURLToPath(import.meta.resolve(source));
  const cases = [
    ...["_components/users/user-credentials-section.tsx", "_components/users/identity/user-authentication-methods.tsx", "_components/users/identity/user-identity-section.tsx", "_components/users/access/user-ban-section.tsx", "_components/teams/team-sections.tsx"].map((owner) => ({ owner, fixture: "_components/scenarios/admin-runtime.preview.ts" })),
    { owner: "billing/_components/commerce/fulfillment-investigation.tsx", fixture: "billing/_components/commerce/scenarios/fulfillment-investigation.preview.ts" },
    { owner: "_components/teams/team-billing-card.tsx", fixture: "_components/teams/team-billing-card.preview.ts" },
    { owner: "_components/console/external-resource-shortcuts.tsx", fixture: "billing/_components/commerce/scenarios/fulfillment-investigation.preview.ts" },
  ];
  for (const item of cases) {
    const importer = fileURLToPath(import.meta.resolve("@xsaas/saas-admin/features/" + item.owner));
    const expected = fileURLToPath(import.meta.resolve("@xsaas/saas-admin/features/" + item.fixture));
    assert.ok(existsSync(expected));
    for (const request of [source, absolute]) {
      assert.equal(resolveStorybookEffect({ source: request, importer: importer + "?v=1" }), expected);
      assert.equal(resolveStorybookEffect({ source: request, importer: importer + ".other.tsx" }), null);
      assert.equal(resolveStorybookEffect({ source: request }), null);
      assert.equal(resolveStorybookEffect({ source: request + "/other", importer }), null);
    }
  }
  assert.ok(storybookAliases.every(({ find }) => !(find instanceof RegExp) || !find.test(source)), source);
});
