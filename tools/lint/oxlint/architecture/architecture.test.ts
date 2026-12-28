import assert from "node:assert/strict";
/** @aiPurpose Verify import boundaries with actual Oxlint parsing, direct source resolution and legitimate exceptions. */
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const OWNER_DIRECTORY = fileURLToPath(new URL(".", import.meta.url));
const REPOSITORY = path.resolve(OWNER_DIRECTORY, "../../../..");
const CLI_TIMEOUT_MS = 30000;
const CORE = "no-app-imports-in-core";
const CONTRACT = "no-runtime-imports-in-contracts";
const CLIENT = "no-server-capabilities-in-client";
const DESIGN_SYSTEM = "no-domain-imports-in-design-system";

const cases: Fixture[] = [
  { file: "src/components/page-import.ts", code: 'import { page } from "@/app/page";', rule: DESIGN_SYSTEM },
  { file: "src/components/business-action.ts", code: 'import { mutate } from "@/actions/mutate";', rule: DESIGN_SYSTEM },
  { file: "src/components/domain-service.ts", code: 'export * from "@/lib/teams/index.ts";', rule: DESIGN_SYSTEM },
  { file: "src/components/domain-state.ts", code: 'import type { Session } from "@/state/session.ts";', rule: DESIGN_SYSTEM },
  { file: "src/components/presentation.ts", code: 'import { cn } from "@/lib/utils.ts";' },
  { file: "src/components/formatting.ts", code: 'import { formatDateTime } from "@/utils/formatting/format-date.ts";' },
  { file: "src/lib/alias.ts", code: 'import { page } from "@/app/page";', rule: CORE },
  { file: "src/utils/relative.ts", code: 'export { page } from "../app/page";', rule: CORE },
  { file: "src/schemas/reexport.ts", code: 'export * from "@/app/page";', rule: CORE },
  { file: "src/db/type.ts", code: 'import type { Page } from "@/app/page";', rule: CORE },
  { file: "src/contracts/query-type.ts", code: 'export type Page = import("@/app/page").Page;', rule: CORE },
  { file: "src/lib/dynamic.ts", code: 'export const load = () => import("@/app/page");', rule: CORE },
  { file: "src/lib/template.ts", code: 'export const load = () => import(`@/app/page`);', rule: CORE },
  { file: "src/lib/normalized.ts", code: 'import { page } from "@/lib/../app/page.ts";', rule: CORE },
  { file: "src/lib/equals.cts", code: 'import page = require("@/app/page");', rule: CORE },
  { file: "src/lib/type-export.ts", code: 'export type * from "@/app/page";', rule: CORE },
  { file: "src/lib/app-root.ts", code: 'import { page } from "@/app";', rule: CORE },
  { file: "src/lib/application-alias.ts", code: 'import { assemble } from "@/application/communications/notifications.ts";', rule: CORE },
  { file: "src/utils/application-relative.ts", code: 'export { assemble } from "../application/notifications";', rule: CORE },
  { file: "src/contracts/application-type.ts", code: 'import type { Bindings } from "@/application";', rule: CORE },
  { file: "src/db/application-query.ts", code: 'export type Context = import("../application/notifications").Bindings;', rule: CORE },
  { file: "src/lib/application-dynamic.ts", code: 'export const load = () => import("@/application/communications/notifications.ts");', rule: CORE },
  { file: "src/lib/application-root.ts", code: 'import { assemble } from "@/application";', rule: CORE },
  { file: "src/lib/application-vocabulary.ts", code: 'import { STATUS } from "@/application/enums";', rule: CORE },
  { file: "src/lib/contract-action.ts", code: 'import { createApplicationAnalytics } from "@/lib/../application/analytics.ts"; import { requireApplicationLiveBrowserAdmin } from "@/application/identity/index.ts"; import { getAuthRequestHeaders } from "../application/identity/auth-actions"; import type { Page } from "@/app/page";', rule: CORE },
  { file: "src/utils/auth.ts", code: 'export { getCurrentSession } from "@/application/identity/current-session.ts"; import { assemble } from "@/application/communications/notifications.ts";', rule: CORE },
  { file: "src/utils/auth.tsx", code: 'export { getCurrentSession } from "@/application/identity/current-session.ts";', rule: CORE },
  { file: "src/utils/auth-full.ts", code: 'import { createApplicationAuth } from "@/application/identity/auth.ts";', rule: CORE },
  { file: "src/utils/auth-lifecycle.ts", code: 'import { createApplicationSessionLifecycle } from "../application/identity/session.ts";', rule: CORE },
  { file: "src/lib/contract-action.tsx", code: 'import { createApplicationAnalytics } from "@/application/analytics/index.ts";', rule: CORE },
  { file: "src/utils/auth-service.ts", code: 'import { createApplicationAuth } from "@/application/identity/auth.ts";', rule: CORE },
  { file: "src/lib/notifications/contract-action.ts", code: 'import { getAuthRequestHeaders } from "@/application/identity/auth-actions.ts";', rule: CORE },
  { file: "src/lib/application-tools.ts", code: 'import { assemble } from "@/application-tools/notifications";' },
  { file: "src/application/communications/notifications.ts", code: 'import type { NotificationService } from "@/lib/notifications/index.ts"; export interface Bindings { service: NotificationService } export function assemble() { return {}; }' },
  { file: "src/lib/computed.ts", code: 'export const load = (name: string) => import(name);' },
  { file: "src/lib/require-call.cts", code: 'const page = require("@/app/page");' },
  { file: "src/lib/vocabulary.ts", code: 'import { STATUS } from "@/constants/roles.ts";' },
  { file: "src/schemas/vocabulary.ts", code: 'export type { Role } from "../constants/roles.ts";' },
  { file: "src/lib/retired-vocabulary.ts", code: 'import { STATUS } from "@/app/enums";', rule: CORE },
  { file: "src/lib/false-vocabulary.ts", code: 'import { status } from "@/app/enums/private";', rule: CORE },
  { file: "src/lib/route.test.ts", code: 'import { page } from "@/app/page";' },
  { file: "src/lib/tests/route.ts", code: 'import { page } from "@/app/page";' },
  { file: "tooling/outside.ts", code: 'import { page } from "@/app/page";' },
  { file: "src/contracts/public/io.ts", code: 'import { readFile } from "node:fs/promises";', rule: CONTRACT },
  { file: "src/contracts/public/bare-io.ts", code: 'export * from "fs/promises";', rule: CONTRACT },
  { file: "src/contracts/public/database.ts", code: 'export * from "../../db/index";', rule: CONTRACT },
  { file: "src/contracts/admin/handler.ts", code: 'import { handler } from "@/api/admin/routes/handler";', rule: CONTRACT },
  { file: "src/contracts/public/handler.ts", code: 'import { handler } from "@/api/runtime/operation.ts";', rule: CONTRACT },
  { file: "src/contracts/public/request.ts", code: 'import { headers } from "next/headers";', rule: CONTRACT },
  { file: "src/contracts/public/service.ts", code: 'export * from "@/utils/session.ts";', rule: CONTRACT },
  { file: "src/contracts/public/action.ts", code: 'import { mutate } from "@/actions/mutate";', rule: CONTRACT },
  { file: "src/contracts/public/transport.ts", code: 'import { os } from "@orpc/server";', rule: CONTRACT },
  { file: "src/contracts/public/dynamic.ts", code: 'export const load = () => import(`cloudflare:workers`);', rule: CONTRACT },
  { file: "src/contracts/public/type.ts", code: 'import type { Secret } from "@/utils/session.ts";' },
  { file: "src/contracts/public/inline-type.ts", code: 'import { type Secret } from "@/utils/session.ts";' },
  { file: "src/contracts/public/export-type.ts", code: 'export { type Secret } from "@/utils/session.ts";' },
  { file: "src/contracts/public/export-all-type.ts", code: 'export type * from "@/utils/session.ts";' },
  { file: "src/contracts/public/query-type.ts", code: 'export type Secret = import("@/utils/session.ts").Secret;' },
  { file: "src/contracts/public/mixed.ts", code: 'import { type Secret, session } from "@/utils/session.ts";', rule: CONTRACT },
  { file: "src/contracts/public/empty.ts", code: 'import {} from "@/utils/session.ts";', rule: CONTRACT },
  { file: "src/contracts/public/metadata.ts", code: 'import { TAGS } from "@/api/openapi/definition.ts";' },
  { file: "src/contracts/public/pure-builtin.ts", code: 'import { join } from "node:path";' },
  { file: "src/contracts/public/io.test.ts", code: 'import { readFile } from "node:fs";' },
  { file: "src/contracts/openapi.ts", code: 'import { readFile } from "node:fs";' },
  { file: "src/contracts/public-operation.ts", code: 'import { readFile } from "node:fs";', rule: CONTRACT },
  { file: "src/contracts/admin-operation.ts", code: 'import { readFile } from "node:fs";', rule: CONTRACT },
  { file: "src/contracts/public/type-equals.cts", code: 'import type fs = require("node:fs");' },
  { file: "src/contracts/public/equals.cts", code: 'import fs = require("node:fs");', rule: CONTRACT },
  { file: "src/client-fixtures/direct.ts", code: '"use client"; import { session } from "@/utils/session.ts";', rule: CLIENT },
  { file: "src/client-fixtures/relative.ts", code: '"use client"; export * from "../utils/session";', rule: CLIENT },
  { file: "src/client-fixtures/js-extension.ts", code: '"use client"; import { session } from "@/utils/session.ts";', rule: CLIENT },
  { file: "src/client-fixtures/relative-extension.ts", code: '"use client"; import { session } from "../utils/session.ts";', rule: CLIENT },
  { file: "src/client-fixtures/dotted-stem.ts", code: '"use client"; import { secret } from "@/utils/secret.service";', rule: CLIENT },
  { file: "src/client-fixtures/index.ts", code: '"use client"; import { secret } from "@/utils/secret";', rule: CLIENT },
  { file: "src/client-fixtures/dynamic.ts", code: '"use client"; export const load = () => import(`@/utils/session`);', rule: CLIENT },
  { file: "src/client-fixtures/node.ts", code: '"use client"; import { Buffer } from "node:buffer";', rule: CLIENT },
  { file: "src/client-fixtures/bare.ts", code: '"use client"; import { join } from "path";', rule: CLIENT },
  { file: "src/client-fixtures/cloudflare.ts", code: '"use client"; import { env } from "cloudflare:workers";', rule: CLIENT },
  { file: "src/client-fixtures/request.ts", code: '"use strict"; "use client"; import { headers } from "next/headers";', rule: CLIENT },
  { file: "src/client-fixtures/marker.ts", code: '"use client"; import "server-only";', rule: CLIENT },
  { file: "src/client-fixtures/type.ts", code: '"use client"; import type { Secret } from "@/utils/session.ts";' },
  { file: "src/client-fixtures/inline-type.ts", code: '"use client"; export { type Secret } from "@/utils/session.ts";' },
  { file: "src/client-fixtures/action.ts", code: '"use client"; import { mutate } from "@/actions/mutate";' },
  { file: "src/client-fixtures/transitive.ts", code: '"use client"; import { session } from "@/lib/bridge";' },
  { file: "src/client-fixtures/computed.ts", code: '"use client"; export const load = (name: string) => import(name);' },
  { file: "src/client-fixtures/comment.ts", code: '/* use client */ import { session } from "@/utils/session.ts";' },
  { file: "src/client-fixtures/late.ts", code: 'export const value = 1; "use client"; import { session } from "@/utils/session.ts";' },
  { file: "src/client-fixtures/decoy.ts", code: '"use client"; import { label } from "@/utils/decoy";' },
  { file: "src/client-fixtures/dynamic-string.ts", code: '"use client"; export const load = () => import("@/utils/session.ts");', rule: CLIENT },
  { file: "src/client-fixtures/type-marker.ts", code: '"use client"; import { value } from "@/utils/type-marker";' },
  { file: "src/client-fixtures/fake-action.ts", code: '"use client"; import { value } from "@/utils/fake-action";', rule: CLIENT },
  { file: "src/client-fixtures/jsx.tsx", code: '"use client"; import { session } from "@/utils/session.ts"; export function Client() { return <div />; }', rule: CLIENT },
  { file: "src/client-fixtures/javascript.js", code: '"use client"; import { session } from "@/utils/session.ts";', rule: CLIENT },
  { file: "src/client-fixtures/escaped-marker.ts", code: '"use client"; import { value } from "@/utils/escaped-marker";', rule: CLIENT },
  { file: "src/design-system/components/actions/app.ts", code: 'import { page } from "@/app/[locale]/page";', rule: DESIGN_SYSTEM },
  { file: "src/design-system/components/actions/relative.ts", code: 'export { page } from "../../../app/page";', rule: DESIGN_SYSTEM },
  { file: "src/design-system/components/actions/root.ts", code: 'export * from "@/app";', rule: DESIGN_SYSTEM },
  { file: "src/design-system/components/actions/application.ts", code: 'import { assemble } from "@/application";', rule: DESIGN_SYSTEM },
  { file: "src/design-system/components/actions/application-type.ts", code: 'export type { Bindings } from "../../../application/notifications";', rule: DESIGN_SYSTEM },
  { file: "src/design-system/components/actions/application-dynamic.ts", code: 'export const load = () => import("@/application/communications/notifications.ts");', rule: DESIGN_SYSTEM },
  { file: "src/design-system/components/actions/enums.ts", code: 'import { STATUS } from "@/app/enums";', rule: DESIGN_SYSTEM },
  { file: "src/design-system/components/actions/normalized.ts", code: 'import { page } from "@/design-system/../app/page.ts";', rule: DESIGN_SYSTEM },
  { file: "src/design-system/components/actions/action.ts", code: 'import { mutate } from "@/actions/mutate";', rule: DESIGN_SYSTEM },
  { file: "src/design-system/components/actions/api.ts", code: 'export * from "@/api/openapi/definition.ts";', rule: DESIGN_SYSTEM },
  { file: "src/design-system/components/actions/mcp.ts", code: 'export { tool } from "@/mcp/tools";', rule: DESIGN_SYSTEM },
  { file: "src/design-system/components/actions/database.ts", code: 'import { db } from "@/db/index.ts";', rule: DESIGN_SYSTEM },
  { file: "src/design-system/components/actions/contracts.ts", code: 'export type * from "@/contracts/public/teams.ts";', rule: DESIGN_SYSTEM },
  { file: "src/design-system/components/actions/state.ts", code: 'import { useSession } from "@/state/session.ts";', rule: DESIGN_SYSTEM },
  { file: "src/design-system/components/actions/service.ts", code: 'import { listTeams } from "@/lib/teams/teams";', rule: DESIGN_SYSTEM },
  { file: "src/design-system/components/actions/service-type.ts", code: 'import type { Team } from "@/lib/teams/teams";', rule: DESIGN_SYSTEM },
  { file: "src/design-system/components/actions/inline-type.ts", code: 'import { type Team } from "@/contracts/public/teams.ts";', rule: DESIGN_SYSTEM },
  { file: "src/design-system/components/actions/type-reexport.ts", code: 'export { type Team } from "@/contracts/public/teams.ts";', rule: DESIGN_SYSTEM },
  { file: "src/design-system/components/actions/type-query.ts", code: 'export type Team = import("@/contracts/public/teams.ts").Team;', rule: DESIGN_SYSTEM },
  { file: "src/design-system/components/actions/dynamic.ts", code: 'export const load = () => import("@/lib/teams/teams");', rule: DESIGN_SYSTEM },
  { file: "src/design-system/components/actions/template.ts", code: 'export const load = () => import(`@/lib/teams/teams`);', rule: DESIGN_SYSTEM },
  { file: "src/design-system/components/actions/equals.cts", code: 'import team = require("@/lib/teams/teams");', rule: DESIGN_SYSTEM },
  { file: "src/design-system/components/actions/type-equals.cts", code: 'import type team = require("@/lib/teams/teams");', rule: DESIGN_SYSTEM },
  { file: "src/design-system/components/actions/side-effect.ts", code: 'import "@/db/index.ts";', rule: DESIGN_SYSTEM },
  { file: "src/design-system/components/actions/empty.ts", code: 'import {} from "@/state/session.ts";', rule: DESIGN_SYSTEM },
  { file: "src/design-system/components/actions/false-utils.ts", code: 'import { cn } from "@/lib/utils/private";', rule: DESIGN_SYSTEM },
  { file: "src/design-system/components/actions/false-utils-name.ts", code: 'import { cn } from "@/lib/utils-other";', rule: DESIGN_SYSTEM },
  { file: "src/design-system/components/actions/false-utils-index.ts", code: 'import { cn } from "@/lib/utils/index.ts";', rule: DESIGN_SYSTEM },
  { file: "src/design-system/components/actions/false-validation.ts", code: 'import { value } from "@/lib/validation-messages-extra";', rule: DESIGN_SYSTEM },
  { file: "src/design-system/components/actions/server.ts", code: 'import { session } from "@/utils/session.ts";', rule: DESIGN_SYSTEM },
  { file: "src/design-system/components/actions/server-js.ts", code: 'import { session } from "@/utils/session.ts";', rule: DESIGN_SYSTEM },
  { file: "src/design-system/components/actions/server-index.ts", code: 'import { secret } from "@/utils/secret";', rule: DESIGN_SYSTEM },
  { file: "src/design-system/components/actions/server-dotted.ts", code: 'import { secret } from "@/utils/secret.service";', rule: DESIGN_SYSTEM },
  { file: "src/design-system/components/actions/server-escaped.ts", code: 'import { value } from "@/utils/escaped-marker";', rule: DESIGN_SYSTEM },
  { file: "src/design-system/components/actions/server-action.ts", code: 'import { mutate } from "@/utils/presentation-action";', rule: DESIGN_SYSTEM },
  { file: "src/design-system/components/actions/cloudflare.ts", code: 'export const load = () => import(`cloudflare:workers`);', rule: DESIGN_SYSTEM },
  { file: "src/design-system/components/actions/node.ts", code: 'import { readFile } from "node:fs/promises";', rule: DESIGN_SYSTEM },
  { file: "src/design-system/components/actions/bare-node.ts", code: 'export * from "fs/promises";', rule: DESIGN_SYSTEM },
  { file: "src/design-system/components/actions/request.ts", code: 'import { cookies } from "next/headers";', rule: DESIGN_SYSTEM },
  { file: "src/design-system/components/actions/marker.ts", code: 'import "server-only";', rule: DESIGN_SYSTEM },
  { file: "src/design-system/components/actions/tsx.tsx", code: 'import { team } from "@/state/team"; export function Button() { return <button />; }', rule: DESIGN_SYSTEM },
  { file: "src/design-system/components/actions/javascript.js", code: 'import { team } from "@/state/team";', rule: DESIGN_SYSTEM },
  { file: "src/design-system/components/actions/styles.ts", code: 'import "@/design-system/index.css";' },
  { file: "src/design-system/components/actions/utils.ts", code: 'import { cn } from "@/lib/utils.ts";' },
  { file: "src/design-system/components/actions/utils-extension.ts", code: 'export { cn } from "../../../lib/utils.js";' },
  { file: "src/design-system/components/actions/utils-normalized.ts", code: 'export { cn } from "@/lib/utils.ts";' },
  { file: "src/design-system/components/actions/validation.ts", code: 'import { translateValidationKey } from "@/lib/validation-messages.ts";' },
  { file: "src/design-system/components/actions/i18n.ts", code: 'import { useTranslations } from "@/i18n/client.ts";' },
  { file: "src/design-system/components/actions/primitive.ts", code: 'export { Button } from "@/design-system/components/actions/button.tsx";' },
  { file: "src/design-system/components/actions/asset.ts", code: 'import { CloseIcon } from "@/design-system/assets/families/icons/actions.ts";' },
  { file: "src/design-system/components/actions/hook.ts", code: 'import { useMediaQuery } from "@/hooks/viewport/useMediaQuery.ts";' },
  { file: "src/design-system/components/actions/text.ts", code: 'import { text } from "@/utils/text.ts";' },
  { file: "src/design-system/components/actions/library.ts", code: 'import * as React from "react"; import { Dialog } from "@base-ui/react/dialog";' },
  { file: "src/design-system/components/actions/state-local.ts", code: 'import { useState } from "react"; export function useOpen() { return useState(false); }' },
  { file: "src/design-system/components/actions/decoy.ts", code: 'import { label } from "@/utils/decoy";' },
  { file: "src/design-system/components/actions/erased-server.ts", code: 'import type { Secret } from "@/utils/session.ts";' },
  { file: "src/design-system/components/actions/pure-node.ts", code: 'import { join } from "node:path";' },
  { file: "src/design-system/components/actions/boundary-name.ts", code: 'import { value } from "@/library/widget"; import { app } from "@/application-tools"; import { other } from "@/apparel";' },
  { file: "src/design-system/components/actions/widget.test.ts", code: 'import { page } from "@/app/page";' },
  { file: "src/design-system/components/actions/widget.spec.tsx", code: 'import { page } from "@/app/page";' },
  { file: "src/design-system/components/tests/widget.ts", code: 'import { page } from "@/app/page";' },
  { file: "src/design-system/components/__tests__/widget.ts", code: 'import { page } from "@/app/page";' },
  { file: "src/design-system/components/fixtures/widget.ts", code: 'import { page } from "@/app/page";' },
  { file: "src/design-system/components/__fixtures__/widget.ts", code: 'import { page } from "@/app/page";' },
  { file: "src/design-system/components/widget.fixture.tsx", code: 'import { page } from "@/app/page";' },
  { file: "src/lib/widget/scenario.fixture.ts", code: 'import { create } from "@/application/widget";' },
  { file: "src/lib/widget/scenario-fixture.ts", code: 'import { create } from "@/application/widget";', rule: CORE },
  { file: "src/client-fixtures/scenario.fixture.ts", code: '"use client"; import { env } from "cloudflare:workers";', rule: CLIENT },
  { file: "src/design-system/editor/widget.ts", code: 'import { listTeams } from "@/lib/teams/teams";' },
  { file: "src/design-system/assets/widget.ts", code: 'import { listTeams } from "@/lib/teams/teams";' },
  { file: "src/design-system/components-extra/widget.ts", code: 'import { listTeams } from "@/lib/teams/teams";' },
  { file: "tooling/design-system/components/widget.ts", code: 'import { listTeams } from "@/lib/teams/teams";' },
  { file: "src/design-system/components/actions/transitive.ts", code: 'import { session } from "@/utils/bridge";' },
  { file: "src/design-system/components/actions/computed.ts", code: 'export const load = (name: string) => import(name);' },
  { file: "src/design-system/components/actions/interpolated.ts", code: 'export const load = (name: string) => import(`@/lib/${name}`);' },
  { file: "src/design-system/components/actions/require-call.cts", code: 'const team = require("@/lib/teams/teams");' },
  { file: "src/design-system/components/actions/unknown-alias.ts", code: 'import { team } from "#domain/teams";' },
];

describe("architecture rules through the real Oxlint parser and CLI", () => {
  let directory: string;
  let output: LintOutput;

  beforeAll(() => {
    directory = mkdtempSync(path.join(OWNER_DIRECTORY, ".fixtures-"));
    const files: Record<string, string> = {
      "src/app/page.ts": "export const page = 1; export interface Page {}",
      "src/constants/roles.ts": '"use strict"; export const STATUS = {}; export interface Role {}',
      "src/application/index.ts": 'export { assemble } from "./notifications"; export type { Bindings } from "./notifications";',
      "src/application/enums.ts": 'export const STATUS = {};',
      "src/lib/notifications/index.ts": 'export interface NotificationService {}',
      "src/utils/session.ts": 'import "server-only"; export const session = 1; export interface Secret {}',
      "src/utils/secret/index.ts": 'import "server-only"; export const secret = 1;',
      "src/utils/secret.service.ts": 'import "server-only"; export const secret = 1;',
      "src/utils/type-marker.ts": 'import type {} from "server-only"; export const value = 1;',
      "src/utils/fake-action.ts": 'import "server-only"; export const value = "use server";',
      "src/utils/escaped-marker.ts": 'import "server' + String.fromCharCode(92) + 'u002donly"; export const value = 1;',
      "src/utils/decoy.ts": `/* import "server-only" */ export const label = 'import "server-only"';`,
      "src/actions/mutate.ts": '"use server"; import "server-only"; export async function mutate() {}',
      "src/lib/bridge.ts": 'export { session } from "@/utils/session.ts";',
      "src/api/openapi/definition.ts": 'export const TAGS = {};',
      "src/utils/presentation-action.ts": '"use server"; export async function mutate() {}',
      "src/utils/bridge.ts": 'export { session } from "@/utils/session.ts";',
    };
    for (const fixture of cases) {
      files[fixture.file] = fixture.code;
    }
    for (const [file, source] of Object.entries(files)) {
      const filename = path.join(directory, file);
      mkdirSync(path.dirname(filename), { recursive: true });
      writeFileSync(filename, source);
    }
    const config = path.join(directory, "oxlint.json");
    writeFileSync(config, JSON.stringify({
      categories: { correctness: "off" },
      jsPlugins: [path.join(OWNER_DIRECTORY, "index.js")],
      rules: Object.fromEntries([CORE, CONTRACT, CLIENT, DESIGN_SYSTEM].map((name) => ["project/" + name, "error"])),
    }));
    const result = spawnSync(path.join(REPOSITORY, "node_modules/.bin/oxlint"), [
      "--config", config, "--disable-nested-config", "--no-ignore", "--threads=1", "--format=json", directory,
    ], { cwd: REPOSITORY, encoding: "utf8", timeout: CLI_TIMEOUT_MS });
    assert.equal(result.error, undefined, result.stderr);
    assert.equal(result.status, 1, result.stdout + result.stderr);
    output = JSON.parse(result.stdout);
    assert.ok(output.diagnostics.length > 0);
  }, CLI_TIMEOUT_MS);

  afterAll(() => {
    if (directory) {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it.each(cases)("$file", ({ file, rule }) => {
    const reports = output.diagnostics.filter((diagnostic) => path.resolve(REPOSITORY, diagnostic.filename) === path.join(directory, file));
    expect(reports.map((diagnostic) => diagnostic.code)).toEqual(rule ? ["project(" + rule + ")"] : []);
  });

  it("reports only the expected violations, including errors with no fabricated AST nodes", () => {
    expect(output.diagnostics).toHaveLength(cases.filter((fixture) => fixture.rule).length);
    expect(output.diagnostics.every((diagnostic) => diagnostic.message.length > 0)).toBe(true);
  });

  it("exits successfully for the legal fixtures through the same CLI and plugin", () => {
    const result = spawnSync(path.join(REPOSITORY, "node_modules/.bin/oxlint"), [
      "--config", path.join(directory, "oxlint.json"), "--disable-nested-config", "--no-ignore", "--threads=1", "--format=json",
      ...cases.filter((fixture) => !fixture.rule).map((fixture) => path.join(directory, fixture.file)),
    ], { cwd: REPOSITORY, encoding: "utf8", timeout: CLI_TIMEOUT_MS });
    assert.equal(result.error, undefined, result.stderr);
    assert.equal(result.status, 0, result.stdout + result.stderr);
    expect(JSON.parse(result.stdout).diagnostics).toEqual([]);
  }, CLI_TIMEOUT_MS);
});

interface Fixture {
  file: string;
  code: string;
  rule?: string;
}

interface LintOutput {
  diagnostics: { filename: string; code: string; message: string }[];
}
