import assert from "node:assert/strict";
/** @aiPurpose Prove repository role boundaries and nested public entries using actual Oxlint syntax handling. */
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, test } from "vitest";

const OWNER_DIRECTORY = fileURLToPath(new URL(".", import.meta.url));
const REPOSITORY = path.resolve(OWNER_DIRECTORY, "../../../..");
const CLI_TIMEOUT_MS = 30_000;
const BOUNDARY = "repository-boundaries";
const ENTRY = "module-public-entry-imports";
const CORE = "no-app-imports-in-core";
const PRESENTATION = "no-domain-imports-in-design-system";
const cases = [
  { file: "src/lib/notifications/db.ts", code: 'import { getDB } from "@/db/index.ts";', rule: BOUNDARY },
  { file: "src/lib/notifications/db-type.ts", code: 'import type { getDB } from "../../db/index.js";', rule: BOUNDARY },
  { file: "src/lib/notifications/orm.ts", code: 'import type { SQL } from "drizzle-orm";', rule: BOUNDARY },
  { file: "src/lib/notifications/runtime.ts", code: 'import { createNotificationRepo } from "@/repo/notifications/index.ts";', rule: BOUNDARY },
  { file: "src/lib/notifications/binding.ts", code: 'export { env } from "cloudflare:workers";', rule: BOUNDARY },
  { file: "src/lib/notifications/context.ts", code: 'export type Headers = import("next/headers").Headers;', rule: BOUNDARY },
  { file: "src/lib/notifications/helper.ts", code: 'import { read } from "@/utils/team-membership.ts";', rule: BOUNDARY },
  { file: "src/lib/notifications/global.ts", code: 'export interface Dependencies { db: D1DatabaseSession }', rule: BOUNDARY },
  { file: "src/lib/notifications/qualified.ts", code: 'export interface Dependencies { db: Cloudflare.D1Database }', rule: BOUNDARY },
  { file: "src/lib/notifications/factory-type.ts", code: 'import type { createNotificationRepo } from "@/repo/notifications/index.ts"; export type Repo = ReturnType<typeof createNotificationRepo>;', rule: BOUNDARY },
  { file: "src/lib/notifications/dynamic.ts", code: 'export const load = () => import(`@/db`);', rule: BOUNDARY },
  { file: "src/lib/notifications/computed.ts", code: 'export const load = (name: string) => import(name);', rule: BOUNDARY },
  { file: "src/lib/notifications/require.cts", code: 'const db = require("@/db/index.ts");', rule: BOUNDARY },
  { file: "src/lib/notifications/contract-use.ts", code: 'import type { NotificationRepo } from "@/repo/notifications/index.ts";' },
  { file: "src/lib/notifications/inline-type.ts", code: 'import { type NotificationRepo } from "@/repo/notifications/index.ts";' },
  { file: "src/lib/notifications/pure-use.ts", code: 'import type { Command } from "./model"; import { LIMIT } from "./policy";' },
  { file: "src/lib/notifications/model/back.ts", code: 'import type { NotificationRepo } from "@/repo/notifications/index.ts";', rule: BOUNDARY },
  { file: "src/lib/notifications/model/service.ts", code: 'import type { Service } from "../contracts";', rule: BOUNDARY },
  { file: "src/repo/notifications/root.ts", code: 'import type { Command } from "@/lib/notifications/index.ts";', rule: BOUNDARY },
  { file: "src/repo/notifications/service.ts", code: 'import { create } from "@/lib/other/service";', rule: BOUNDARY },
  { file: "src/repo/notifications/mixed.ts", code: 'import { read } from "@/utils/team-membership.ts";', rule: BOUNDARY },
  { file: "src/repo/notifications/identity.ts", code: 'import { getCurrentSession } from "@/utils/auth.ts";', rule: BOUNDARY },
  { file: "src/repo/notifications/action.ts", code: 'export * from "@/actions/notifications";', rule: BOUNDARY },
  { file: "src/repo/notifications/app.ts", code: 'import { create } from "@/application/communications/notifications.ts";', rule: CORE },
  { file: "src/repo/notifications/model-use.ts", code: 'import type { Command } from "@/lib/notifications/model/index.ts";' },
  { file: "src/repo/notifications/model-value.ts", code: 'import { Command } from "@/lib/notifications/model/index.ts";', rule: BOUNDARY },
  { file: "src/repo/notifications/policy-use.ts", code: 'import { LIMIT } from "@/lib/notifications/policy/index.ts";' },
  { file: "src/repo/notifications/db-use.ts", code: 'import { table } from "@/db/schema.ts"; import { eq } from "drizzle-orm";' },
  { file: "src/repo/notifications/contracts.ts", code: 'import type { Row } from "@/db/schema.ts";', rule: BOUNDARY },
  { file: "src/application/communications/notifications.ts", code: 'import { getDB } from "@/db/index.ts"; import { create } from "@/repo/notifications/index.ts";' },
  { file: "src/application/communications/notifications-access.ts", code: 'import { userTable } from "@/db/schema.ts";', rule: BOUNDARY },
  { file: "src/consumer/model.ts", code: 'import type { Command } from "@/lib/notifications/model/index.ts";' },
  { file: "src/consumer/policy.ts", code: 'import { LIMIT } from "@/lib/notifications/policy/index.ts";' },
  { file: "src/consumer/model-deep.ts", code: 'import type { Command } from "@/lib/notifications/model/contracts.ts";', rule: ENTRY },
  { file: "src/consumer/repo-deep.ts", code: 'import { create } from "@/repo/notifications/client.ts";', rule: ENTRY },
  { file: "src/lib/notifications/self.ts", code: 'import { create } from "./index";', rule: ENTRY },
  { file: "src/lib/notifications/model/self.ts", code: 'import type { Command } from "./index";', rule: ENTRY },
  { file: "src/lib/unmigrated/db.ts", code: 'import { getDB } from "@/db/index.ts";' },
  { file: "src/lib/notifications/tests/isolated.ts", code: 'import { getDB } from "@/db/index.ts";' },
  { file: "src/lib/promotion/claims/service.fixture.ts", code: 'import { promotionClaimTable } from "@/db/promotion-schema.ts";' },
  { file: "src/lib/promotion/claims/service.fixture.mts", code: 'import { createD1PromotionClaimsRepo } from "@/repo/promotion/index.ts";' },
  { file: "src/lib/promotion/claims/service-fixture.ts", code: 'import { promotionClaimTable } from "@/db/promotion-schema.ts";', rule: BOUNDARY },
  { file: "src/lib/promotion/claims/service.fixture.worker.ts", code: 'import { promotionClaimTable } from "@/db/promotion-schema.ts";', rule: BOUNDARY },
  { file: "src/lib/feedback/db.ts", code: 'import { getDB } from "@/db/index.ts";', rule: BOUNDARY },
  { file: "src/lib/analytics/server/orm.ts", code: 'import { sql } from "drizzle-orm";', rule: BOUNDARY },
  { file: "src/lib/scheduler/db.ts", code: 'import type { getDB } from "@/db/index.ts";', rule: BOUNDARY },
  { file: "src/lib/maintenance/repo.ts", code: 'import { createRetentionRepo } from "@/repo/maintenance/index.ts";', rule: BOUNDARY },
  { file: "src/lib/teams/infra.ts", code: 'export interface Dependencies { db: D1DatabaseSession }', rule: BOUNDARY },
  { file: "src/lib/workspaces/orm.ts", code: 'import type { InferSelectModel } from "drizzle-orm";', rule: BOUNDARY },
  { file: "src/lib/cms/entry/repo.ts", code: 'import { createCmsEntryRepo } from "@/repo/cms/index.ts";', rule: BOUNDARY },
  { file: "src/lib/billing/commerce/db.ts", code: 'export type Row = import("@/db/billing-schema.ts").Purchase;', rule: BOUNDARY },
  { file: "src/lib/promotion/claims/repo.ts", code: 'export { createD1PromotionClaimsRepo } from "@/repo/promotion/index.ts";', rule: BOUNDARY },
  { file: "src/lib/email/db.ts", code: 'import { eq } from "drizzle-orm";', rule: BOUNDARY },
  { file: "src/lib/account/db.ts", code: 'import { userTable } from "@/db/user-schema.ts";', rule: BOUNDARY },
  { file: "src/lib/auth/db.ts", code: 'import { getDB } from "@/db/index.ts";', rule: BOUNDARY },
  { file: "src/lib/api-keys/repo.ts", code: 'import { createApiKeyRepo } from "@/repo/api-keys/index.ts";', rule: BOUNDARY },
  { file: "src/lib/oauth/db.ts", code: 'import { getDB } from "@/db/index.ts";', rule: BOUNDARY },
  { file: "src/lib/admin/billing/db.ts", code: 'import { getDB } from "@/db/index.ts";', rule: BOUNDARY },
  { file: "src/lib/analytics/server/contract.ts", code: 'import type { AnalyticsRepo } from "@/repo/analytics/index.ts";' },
  { file: "src/lib/analytics/server/payload.ts", code: 'declare function createPayload(): string; export type Payload = ReturnType<typeof createPayload>;' },
  { file: "src/lib/cms/factory-type.ts", code: 'import type { createCmsRepo as make } from "@/repo/cms/index.ts"; export type Repo = ReturnType<typeof make>;', rule: BOUNDARY },
  { file: "src/lib/billing/model.ts", code: 'import type { BillingCommerceRepo } from "@/repo/billing/index.ts";', rule: BOUNDARY },
  { file: "src/lib/cms/model/service.ts", code: 'import { createCmsService } from "../service";', rule: BOUNDARY },
  { file: "src/repo/cms/helpers.ts", code: 'import { chunk } from "@/utils/async/chunk.ts";' },
  { file: "src/repo/cms/model.ts", code: 'import { CMS_ENTRY_STATUS } from "@/lib/cms/model/index.ts";' },
  { file: "src/repo/billing/values.ts", code: 'import { canonical } from "@/lib/billing/ledger/values.ts";' },
  { file: "src/repo/email/service.ts", code: 'import { send } from "@/lib/email/outbound/service.ts";', rule: BOUNDARY },
  { file: "src/repo/billing/context.ts", code: 'export { headers } from "next/headers";', rule: BOUNDARY },
  { file: "src/repo/cms/rows/contracts.ts", code: 'import type { SQL } from "drizzle-orm";', rule: BOUNDARY },
  { file: "src/application/cms/queries.ts", code: 'import { cmsEntryTable } from "@/db/schema.ts";', rule: BOUNDARY },
  { file: "src/application/billing/queries.ts", code: 'import { eq } from "drizzle-orm";', rule: BOUNDARY },
  { file: "src/application/identity/resources.ts", code: 'import { getDB } from "@/db/index.ts"; import { createAuthDatabase } from "@/repo/identity/index.ts";' },
  { file: "src/lib/cms/inline-factory.ts", code: 'export type Repo = ReturnType<typeof import("@/repo/cms/index.ts").createCmsRepo>;', rule: BOUNDARY },
  { file: "src/lib/auth/binding.ts", code: 'import { env } from "cloudflare:workers";', rule: BOUNDARY },
  { file: "src/lib/admin/database-inspector/native.ts", code: 'export interface Deps { database: D1DatabaseSession }', rule: BOUNDARY },
  { file: "src/consumer/billing-repo-deep.ts", code: 'import type { BillingLedgerRepo } from "@/repo/billing/contracts.ts";', rule: ENTRY },
  { file: "src/consumer/email-repo-deep.ts", code: 'import { createEmailRepo } from "@/repo/email/client.ts";', rule: ENTRY },
  { file: "src/consumer/cms-model.ts", code: 'import type { CmsEntry } from "@/lib/cms/model/index.ts";' },
  { file: "src/repo/email/self.ts", code: 'import { createEmailRepo } from "./index";', rule: ENTRY },
  { file: "src/application/billing/session.ts", code: 'import { createDatabaseClient } from "@/db/index.ts";' },
  { file: "src/repo/identity/native-contracts.ts", code: 'export interface NativeWrites { prepare(): D1PreparedStatement[] }' },
  { file: "src/repo/billing/shared-query.ts", code: 'import { queryLimit } from "@/lib/billing/queries/common.ts"; import { emptyFulfillmentCounts } from "@/lib/billing/commerce/fulfillment-summary.ts";' },
  { file: "src/repo/billing/shared-ledger.ts", code: 'import { balanceKey } from "@/lib/billing/ledger/allocation.ts"; import { promotionSourceRequestKey } from "@/lib/billing/ledger/contracts.ts";' },
  { file: "src/repo/billing/shared-selector.ts", code: 'import type { ExceptionRule } from "@/lib/billing/queries/exceptions/selector.ts";' },
  { file: "src/lib/billing/commerce/recovery/policy.ts", code: 'import type { CheckoutLink } from "../../model"; import { providerId } from "../facts/normalize"; import { assertInvoiceLineage } from "../invoice-lineage";' },
  { file: "src/repo/billing/mixed-facts.ts", code: 'import { read } from "@/lib/billing/commerce/facts/service";', rule: BOUNDARY },
  { file: "src/repo/notifications/inspection.ts", code: 'import { defineStoredDatabaseQuery } from "@/repo/query/index.ts";' },
  { file: "src/repo/notifications/query-private.ts", code: 'import { defineStoredDatabaseQuery } from "@/repo/query/definition.ts";', rule: ENTRY },
  { file: "src/repo/query/self.ts", code: 'import { decodeRepositoryRow } from "./index";', rule: ENTRY },
];

const workspaceCases = [
  { file: "packages/saas-server/src/modules/notifications/schema-use.ts", code: 'import { schema } from "@xsaas/saas-server/modules/communications/schemas/notification.ts"; import { z } from "@xsaas/saas-server/contracts/validation.ts"; import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";', rules: [] },
  { file: "packages/saas-server/src/modules/notifications/sibling-use.ts", code: 'import { call } from "./repository";', rules: [] },
  { file: "packages/saas-server/src/modules/notifications/sibling-js.ts", code: 'import { call } from "./repository.js";', rules: [] },
  { file: "packages/saas-server/src/modules/notifications/repo-use.ts", code: 'import type { Repo } from "./repository/index.ts";', rules: [] },
  { file: "packages/saas-server/src/modules/notifications/concrete-repo.ts", code: 'import { create } from "./repository/index.ts";', rules: [BOUNDARY] },
  { file: "packages/saas-server/src/modules/notifications/concrete-repo-private.ts", code: 'import { create } from "./repository/client.ts";', rules: [BOUNDARY, ENTRY] },
  { file: "packages/saas-server/src/modules/notifications/own-index.ts", code: 'import { run } from "./index.ts";', rules: [ENTRY] },
  { file: "packages/saas-server/src/modules/notifications/own-storage.ts", code: 'import { table } from "./storage/notification-schema.ts";', rules: [BOUNDARY] },
  { file: "packages/saas-server/src/modules/notifications/shared-storage.ts", code: 'import { commonColumns } from "@xsaas/saas-server/runtime/storage/common-columns.ts";', rules: [BOUNDARY] },
  { file: "packages/saas-server/src/modules/notifications/model/schema-use.ts", code: 'import type { Input } from "@xsaas/saas-server/modules/communications/schemas/notification.ts"; import type { z } from "@xsaas/saas-server/contracts/validation.ts";', rules: [] },
  { file: "packages/saas-server/src/modules/notifications/model/storage.ts", code: 'import type { Row } from "../storage/notification-schema.ts";', rules: [BOUNDARY] },
  { file: "packages/saas-server/src/modules/notifications/model/service.ts", code: 'import { run } from "../service.ts";', rules: [BOUNDARY] },
  { file: "packages/saas-server/src/modules/notifications/model/runtime.ts", code: 'import "server-only";', rules: [BOUNDARY] },
  { file: "packages/saas-server/src/modules/notifications/model/self.ts", code: 'import type { Command } from "./index.ts";', rules: [ENTRY] },
  { file: "packages/saas-server/src/modules/notifications/repository/contracts.ts", code: 'import type { Input } from "@xsaas/saas-server/modules/communications/schemas/notification.ts"; import type { z } from "@xsaas/saas-server/contracts/validation.ts"; export interface Repo {}', rules: [] },
  { file: "packages/saas-server/src/modules/notifications/repository/schema-value/contracts.ts", code: 'import { schema } from "@xsaas/saas-server/modules/communications/schemas/notification.ts";', rules: [BOUNDARY] },
  { file: "packages/saas-server/src/modules/notifications/repository/storage/contracts.ts", code: 'import type { Row } from "@xsaas/saas-server/runtime/storage/schema.ts";', rules: [BOUNDARY] },
  { file: "packages/saas-server/src/modules/notifications/repository/request.ts", code: 'import { headers } from "next/headers";', rules: [BOUNDARY] },
  { file: "packages/saas-server/src/modules/notifications/repository/query-use.ts", code: 'import { read } from "@xsaas/saas-server/runtime/storage/index.ts";', rules: [] },
  { file: "packages/saas-server/src/modules/notifications/repository/query-private.ts", code: 'import { read } from "@xsaas/saas-server/runtime/storage/select.ts";', rules: [ENTRY] },
  { file: "packages/saas-server/src/modules/notifications/repository/service.ts", code: 'import { run } from "@xsaas/saas-server/modules/notifications/index.ts";', rules: [BOUNDARY] },
  { file: "packages/saas-server/src/modules/identity/repository/registration-use.ts", code: 'import { pattern } from "@xsaas/saas-server/modules/identity/auth/registration-pattern.ts";', rules: [] },
  { file: "packages/saas-server/src/modules/cms/repository/blog-use.ts", code: 'import { path } from "@xsaas/saas-server/modules/content/blog-routing.ts";', rules: [] },
  { file: "packages/saas-server/src/modules/identity/storage/user-schema.ts", code: 'import { commonColumns } from "@xsaas/saas-server/runtime/storage/common-columns.ts";', rules: [] },
  { file: "packages/saas-server/src/runtime/storage/schema.ts", code: 'export { table } from "@xsaas/saas-server/modules/notifications/storage/notification-schema.ts";', rules: [] },
  { file: "packages/saas-server/src/runtime/storage/self.ts", code: 'import { read } from "./index.ts";', rules: [ENTRY] },
  { file: "packages/saas-server/src/consumers/notification-public.ts", code: 'import { run } from "@xsaas/saas-server/modules/notifications/index.ts";', rules: [] },
  { file: "packages/saas-server/src/consumers/notification-private.ts", code: 'import { run } from "@xsaas/saas-server/modules/notifications/service.ts";', rules: [ENTRY] },
  { file: "packages/saas-server/src/consumers/notification-private-type.ts", code: 'import type { Input } from "@xsaas/saas-server/modules/notifications/contracts.ts";', rules: [ENTRY] },
  { file: "packages/saas-server/src/consumers/model-public.ts", code: 'import type { Command } from "@xsaas/saas-server/modules/notifications/model/index.ts";', rules: [] },
  { file: "packages/saas-server/src/consumers/model-private.ts", code: 'import type { Command } from "@xsaas/saas-server/modules/notifications/model/contracts.ts";', rules: [ENTRY] },
  { file: "packages/tooling/src/utils/target-context.mjs", code: 'import { target } from "../application/context.mjs";', rules: [] },
  { file: "packages/tooling/src/utils/target-composition.mts", code: 'import type { create } from "@xsaas/saas-server/composition/example.ts";', rules: [CORE] },
  { file: "packages/saas-server/src/modules/notifications/composition.ts", code: 'import { create } from "@xsaas/saas-server/composition/example.ts";', rules: [CORE, BOUNDARY] },
  { file: "packages/ui/src/components/pure-svg.tsx", code: 'import { namespace } from "@xsaas/ui/lib/icon-id-namespace.ts";', rules: [] },
  { file: "packages/ui/src/components/domain.tsx", code: 'import type { Command } from "@xsaas/saas-server/modules/notifications/model/index.ts";', rules: [PRESENTATION] },
  { file: "packages/ui/src/components/server.tsx", code: 'import { read } from "../lib/server.ts";', rules: [PRESENTATION] },
  { file: "packages/ui/src/lib/composition.ts", code: 'import { create } from "@xsaas/saas-server/composition/example.ts";', rules: [CORE] },
];
const fixtures = [
  ...cases.map(({ file, code, rule }) => ({ file, code, rules: rule === CORE ? [CORE, BOUNDARY] : rule ? [rule] : [] })),
  ...workspaceCases,
];
const workspaceSupport = {
  "packages/saas-server/src/modules/notifications/index.ts": 'export { run } from "./service";',
  "packages/saas-server/src/modules/notifications/service.ts": 'import "server-only"; export function run() {}',
  "packages/saas-server/src/modules/notifications/contracts.ts": 'export interface Input {}',
  "packages/saas-server/src/modules/notifications/repository.ts": 'import "server-only"; export function call() {}',
  "packages/saas-server/src/modules/notifications/repository/index.ts": 'export { create } from "./client"; export type { Repo } from "./contracts";',
  "packages/saas-server/src/modules/notifications/repository/client.ts": 'export function create() {}',
  "packages/saas-server/src/modules/notifications/model/index.ts": 'export type { Command } from "./contracts";',
  "packages/saas-server/src/modules/notifications/model/contracts.ts": 'export interface Command {}',
  "packages/saas-server/src/modules/notifications/storage/notification-schema.ts": 'export const table = {}; export interface Row {}',
  "packages/saas-server/src/modules/communications/schemas/notification.ts": 'export const schema = {}; export interface Input {}',
  "packages/saas-server/src/modules/identity/auth/registration-pattern.ts": 'export const pattern = "email";',
  "packages/saas-server/src/modules/content/blog-routing.ts": 'export const path = "/blog";',
  "packages/saas-server/src/contracts/validation.ts": 'export const z = {};',
  "packages/saas-server/src/contracts/action-error.ts": 'export const ActionError = Error;',
  "packages/saas-server/src/runtime/storage/index.ts": 'export { read } from "./select";',
  "packages/saas-server/src/runtime/storage/select.ts": 'export function read() {}',
  "packages/saas-server/src/runtime/storage/common-columns.ts": 'export const commonColumns = {};',
  "packages/saas-server/src/composition/example.ts": 'export function create() {}',
  "packages/tooling/src/application/context.mjs": 'export const target = "explicit";',
  "packages/ui/src/lib/icon-id-namespace.ts": 'export function namespace(value: string) { return value; }',
  "packages/ui/src/lib/server.ts": 'import "server-only"; export function read() {}',
};

describe("repository architecture", () => {
  let directory: string;
  let diagnostics: { filename: string; code: string; message: string }[];

  beforeAll(() => {
    directory = mkdtempSync(path.join(OWNER_DIRECTORY, ".fixtures-repository-"));
    for (const { file, code } of [...Object.entries(workspaceSupport).map(([file, code]) => ({ file, code })), ...fixtures]) {
      const filename = path.join(directory, file);
      mkdirSync(path.dirname(filename), { recursive: true });
      writeFileSync(filename, code);
    }
    writeFileSync(path.join(directory, "src/lib/notifications/model/index.ts"), 'export type { Command } from "./contracts";');
    mkdirSync(path.join(directory, "src/lib/notifications/policy"), { recursive: true });
    writeFileSync(path.join(directory, "src/lib/notifications/policy/index.ts"), 'export { LIMIT } from "./rules";');
    writeFileSync(path.join(directory, "oxlint.json"), JSON.stringify({
      categories: { correctness: "off" },
      jsPlugins: [path.join(OWNER_DIRECTORY, "index.js")],
      rules: {
        ["project/" + BOUNDARY]: "error",
        ["project/" + CORE]: "error",
        ["project/" + PRESENTATION]: "error",
        ["project/" + ENTRY]: ["error", { modules: [
          ...JSON.parse(readFileSync(path.join(OWNER_DIRECTORY, "modules/oxlint.config.json"), "utf8")).rules["project/" + ENTRY][1].modules,
          "packages/saas-server/src/modules/notifications", "packages/saas-server/src/modules/notifications/model",
          "packages/saas-server/src/modules/notifications/repository", "packages/saas-server/src/runtime/storage",
        ] }],
      },
    }));
    const result = spawnSync(path.join(REPOSITORY, "node_modules/.bin/oxlint"), [
      "--config", path.join(directory, "oxlint.json"), "--disable-nested-config", "--no-ignore", "--threads=1", "--format=json", directory,
    ], { cwd: REPOSITORY, encoding: "utf8", timeout: CLI_TIMEOUT_MS });
    assert.equal(result.error, undefined, result.stderr);
    assert.equal(result.status, 1, result.stdout + result.stderr);
    diagnostics = JSON.parse(result.stdout).diagnostics;
  }, CLI_TIMEOUT_MS);

  afterAll(() => {
    if (directory) {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  test.each(fixtures)("$file", ({ file, rules }) => {
    const reports = diagnostics.filter((report) => path.resolve(REPOSITORY, report.filename) === path.join(directory, file));
    const expected = rules.map((rule) => "project(" + rule + ")");
    assert.deepEqual(reports.map((report) => report.code).sort(), expected.sort(), JSON.stringify(reports));
  });

  test("reports only the declared violations and names the actual native public entry", () => {
    expect(diagnostics).toHaveLength(fixtures.reduce((count, fixture) => count + fixture.rules.length, 0));
    const filename = path.join(directory, "packages/saas-server/src/consumers/notification-private.ts");
    const report = diagnostics.find((item) => path.resolve(REPOSITORY, item.filename) === filename);
    expect(report?.message).toContain("@xsaas/saas-server/modules/notifications/index.ts");
    expect(report?.message).not.toContain("@/packages/");
  });
});
