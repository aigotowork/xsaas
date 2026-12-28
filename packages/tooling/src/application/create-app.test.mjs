import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { parse } from "jsonc-parser";
import { afterEach, describe, expect, test } from "vitest";

import { discoverApplications, resolveApplicationContext } from "./context.mjs";
import { createApplication, formatCreateSummary, parseCreateArgs } from "./create-app.mjs";

const fixtures = [];

afterEach(() => {
  for (const directory of fixtures.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

describe("createApplication", () => {
  test("scaffolds a new app, rewrites manifests/wrangler/clients/tsconfig, and integrates with context discovery", () => {
    const root = createWorkspaceFixture();
    const result = createApplication({
      id: "acme-notes",
      from: "example",
      displayName: "Acme Notes",
      root,
    });

    expect(result.id).toBe("acme-notes");
    expect(result.from).toBe("example");
    expect(result.projectName).toBe("acme-notes");
    expect(result.ports).toEqual({ host: 4430, client: 4431, admin: 4432 });
    expect(result.dryRun).toBe(false);
    expect(result.nextSteps).toContain("pnpm app --app acme-notes config:generate");
    expect(result.nextSteps).toContain("pnpm app --app acme-notes generate");

    const manifest = JSON.parse(readFileSync(path.join(result.appRoot, "package.json"), "utf8"));
    expect(manifest.name).toBe("@xsaas-app/acme-notes");
    expect(manifest.xsaas.id).toBe("acme-notes");
    expect(manifest.xsaas.projectName).toBe("acme-notes");
    expect(manifest.xsaas.ports).toEqual({ host: 4430, client: 4431, admin: 4432 });
    expect(manifest.xsaas).not.toHaveProperty("legacyCatalogRoot");
    expect(manifest.xsaas).not.toHaveProperty("legacyBindingsPath");
    expect(manifest.scripts.dev).toContain("--app acme-notes dev");
    expect(manifest.scripts.build).toContain("--app acme-notes build");

    for (const surface of ["host", "client", "admin", "server"]) {
      const surfaceManifest = JSON.parse(readFileSync(path.join(result.appRoot, surface, "package.json"), "utf8"));
      expect(surfaceManifest.name).toBe(`@xsaas-app/acme-notes-${surface}`);
    }

    const wranglerRaw = readFileSync(path.join(result.appRoot, "host/wrangler.jsonc"), "utf8");
    expect(wranglerRaw).toContain("// local template comment");
    const wrangler = parse(wranglerRaw, [], { allowTrailingComma: true });
    expect(wrangler.name).toBe("acme-notes-local");
    expect(wrangler.d1_databases[0].database_name).toBe("acme-notes-local-db");
    expect(wrangler.d1_databases[0].database_id).toMatch(/^[0-9a-f-]{36}$/);
    expect(wrangler.d1_databases[0].database_id).not.toBe("00000000-0000-0000-0000-000000000002");
    expect(wrangler.d1_databases[0].remote).toBe(false);
    expect(wrangler.kv_namespaces[0].id).toMatch(/^[0-9a-f]{32}$/);
    expect(wrangler.kv_namespaces[0].id).not.toBe("00000000000000000000000000000002");
    expect(wrangler.kv_namespaces[0].remote).toBe(false);
    expect(wrangler.r2_buckets[0].bucket_name).toBe("acme-notes-local-bucket");
    expect(wrangler.r2_buckets[0].remote).toBe(false);

    const constants = readFileSync(path.join(result.appRoot, "config/constants.ts"), "utf8");
    expect(constants).toContain('siteName: "Acme Notes"');
    expect(constants).toContain('siteUrl: getSiteUrl("https://acme-notes.example.invalid")');
    expect(constants).toContain('SESSION_COOKIE_NAME = "acme_notes_session"');
    expect(constants).toContain('AUTH_SESSION_PRESENT_COOKIE_NAME = "acme_notes_session_present"');

    const clientConfig = JSON.parse(readFileSync(path.join(result.appRoot, "clients/client.config.json"), "utf8"));
    expect(clientConfig).toEqual({
      product: "Acme Notes",
      version: "0.1.0",
      sdkPackage: "@acme-notes/sdk",
      cliPackage: "@acme-notes/cli",
      command: "acme-notes",
      envPrefix: "ACME_NOTES",
      configDirectory: "acme-notes",
      admin: {
        sdkPackage: "@acme-notes/admin-sdk",
        cliPackage: "@acme-notes/admin-cli",
        command: "acme-notes-admin",
        envPrefix: "ACME_NOTES_ADMIN",
        configDirectory: "acme-notes-admin",
      },
    });

    const tsconfig = JSON.parse(readFileSync(path.join(root, "tsconfig.json"), "utf8"));
    expect(tsconfig.references).toContainEqual({ path: "./apps/acme-notes/tsconfig.json" });

    const context = resolveApplicationContext({ app: "acme-notes", root });
    expect(context.id).toBe("acme-notes");
    expect(context.ports).toEqual({ host: 4430, client: 4431, admin: 4432 });
    expect(discoverApplications({ root }).map((entry) => entry.id)).toContain("acme-notes");
  });

  test("excludes private env files, caches, build outputs, generated sources, release.json, and generated client packages while keeping .env.example", () => {
    const root = createWorkspaceFixture();
    const result = createApplication({ id: "clean-app", from: "example", root });

    expect(existsSync(path.join(result.appRoot, "host/.env.example"))).toBe(true);
    expect(existsSync(path.join(result.appRoot, "clients/client.config.json"))).toBe(true);
    expect(existsSync(path.join(result.appRoot, "clients/README.md"))).toBe(true);

    const excludedPaths = [
      ".env",
      "host/.env",
      "host/.env.local",
      ".build/host/index.js",
      ".cache/cloudflare/state.sqlite",
      "node_modules/pkg/index.js",
      ".wrangler/tmp/file.txt",
      "generated/i18n/messages.ts",
      "release.json",
      "clients/sdk/index.ts",
      "clients/cli/index.ts",
      "clients/admin-sdk/index.ts",
      "clients/admin-cli/index.ts",
    ];
    for (const excluded of excludedPaths) {
      expect(existsSync(path.join(result.appRoot, excluded))).toBe(false);
      expect(result.copiedFiles).not.toContain(excluded);
    }
  });

  test("auto-allocates ports above existing max and rejects colliding explicit portsBase", () => {
    const root = createWorkspaceFixture();

    expect(() => createApplication({ id: "collide-app", from: "example", portsBase: 4420, root }))
      .toThrow("collide");
    expect(() => createApplication({ id: "collide-mid", from: "example", portsBase: 4422, root }))
      .toThrow("collide");

    const explicit = createApplication({ id: "custom-ports", from: "example", portsBase: 4600, root });
    expect(explicit.ports).toEqual({ host: 4600, client: 4601, admin: 4602 });

    const nextAuto = createApplication({ id: "next-auto", from: "example", root });
    expect(nextAuto.ports).toEqual({ host: 4610, client: 4611, admin: 4612 });
  });

  test("rejects invalid ids, unknown templates, and duplicate applications", () => {
    const root = createWorkspaceFixture();

    for (const badId of ["", "Upper", "123app", "bad_name", "../escape", "trailing-"]) {
      expect(() => createApplication({ id: badId, from: "example", root })).toThrow("Invalid application id");
    }
    expect(() => createApplication({ id: "valid-app", from: "missing-template", root }))
      .toThrow('Unknown template application "missing-template"');
    expect(() => createApplication({ id: "example", from: "example", root }))
      .toThrow('Application "example" already exists');
  });

  test("dryRun leaves disk and tsconfig untouched while reporting planned files and ports", () => {
    const root = createWorkspaceFixture();
    const tsconfigBefore = readFileSync(path.join(root, "tsconfig.json"), "utf8");

    const result = createApplication({ id: "preview-app", from: "example", dryRun: true, root });

    expect(result.dryRun).toBe(true);
    expect(result.ports).toEqual({ host: 4430, client: 4431, admin: 4432 });
    expect(result.copiedFiles.length).toBeGreaterThan(0);
    expect(existsSync(path.join(root, "apps/preview-app"))).toBe(false);
    expect(readFileSync(path.join(root, "tsconfig.json"), "utf8")).toBe(tsconfigBefore);
    expect(formatCreateSummary(result)).toContain("[dry-run]");
  });

  test("parseCreateArgs handles positional id and optional flags", () => {
    expect(parseCreateArgs(["my-app"])).toEqual({ id: "my-app", dryRun: false });
    expect(parseCreateArgs([
      "my-app",
      "--from",
      "fieldnotes",
      "--name",
      "My App",
      "--project-name=my-proj",
      "--ports-base",
      "4500",
      "--dry-run",
    ])).toEqual({
      id: "my-app",
      from: "fieldnotes",
      displayName: "My App",
      projectName: "my-proj",
      portsBase: 4500,
      dryRun: true,
    });
    expect(() => parseCreateArgs([])).toThrow("Usage:");
    expect(() => parseCreateArgs(["my-app", "--ports-base", "abc"])).toThrow("Invalid --ports-base");
    expect(() => parseCreateArgs(["my-app", "--unknown", "1"])).toThrow("Unknown option");
  });

  test("sanitizes starter-like wrangler.jsonc by stripping template deployment settings and rewriting queues", () => {
    const root = createWorkspaceFixture();
    const starterWrangler = {
      account_id: "template-account-id",
      name: "xsaas",
      routes: [{ pattern: "xsaas.example.test", custom_domain: true }],
      queues: {
        producers: [{ binding: "SCHEDULER_QUEUE", queue: "xsaas-scheduler" }],
        consumers: [{ queue: "xsaas-scheduler", max_retries: 5, dead_letter_queue: "xsaas-scheduler-dlq" }],
      },
      send_email: [{ name: "EMAIL", allowed_sender_addresses: ["no-reply@xsaas.example.test"] }],
      migrations: [{ tag: "v1", new_sqlite_classes: ["DOQueueHandler"] }],
      vars: {
        APP_TEST_MODE: "false",
        FEATURE_TURNSTILE_ENABLED: "true",
        ICONIFY_API_ORIGIN: "https://api.iconify.design",
        CLOUDFLARE_ACCOUNT_ID: "template-account-id",
        CLOUDFLARE_ZONE_ID: "template-zone-id",
        CLOUDFLARE_QUEUE_IDS: "[]",
        GOOGLE_CLIENT_ID: "template-google-client",
        EMAIL_FROM: "no-reply@xsaas.example.test",
        EMAIL_FROM_NAME: "xsaas",
        EMAIL_REPLY_TO: "owner@xsaas.example.test",
        STRIPE_PORTAL_CONFIG_ID: "bpc_template",
        STRIPE_PRICE_PRO: "price_template_pro",
        STRIPE_PRICE_PRO_YEAR: "price_template_pro_year",
      },
      d1_databases: [{ binding: "D1_DB", database_name: "xsaas-db", database_id: "00000000-0000-0000-0000-000000000001" }],
      kv_namespaces: [
        { binding: "KV_STORE", id: "11111111111111111111111111111111" },
        { binding: "OAUTH_KV", id: "11111111111111111111111111111111" },
      ],
    };
    writeFileSync(path.join(root, "apps/example/host/wrangler.jsonc"), JSON.stringify(starterWrangler, null, 2), "utf8");

    const result = createApplication({ id: "fresh-app", from: "example", root });
    const wrangler = parse(readFileSync(path.join(result.appRoot, "host/wrangler.jsonc"), "utf8"), [], { allowTrailingComma: true });

    expect(wrangler.name).toBe("fresh-app-local");
    expect(wrangler.account_id).toBeUndefined();
    expect(wrangler.routes).toBeUndefined();
    expect(wrangler.send_email).toBeUndefined();
    expect(wrangler.migrations).toBeUndefined();
    expect(wrangler.workers_dev).toBe(false);
    expect(wrangler.d1_databases[0].remote).toBe(false);
    expect(wrangler.kv_namespaces[0].id).toMatch(/^[0-9a-f]{32}$/);
    expect(wrangler.kv_namespaces[0].id).not.toBe("11111111111111111111111111111111");
    expect(wrangler.kv_namespaces[1].id).toBe(wrangler.kv_namespaces[0].id);
    expect(wrangler.kv_namespaces[0].remote).toBe(false);
    expect(wrangler.kv_namespaces[1].remote).toBe(false);
    expect(wrangler.queues).toEqual({
      producers: [{ binding: "SCHEDULER_QUEUE", queue: "fresh-app-local-scheduler" }],
      consumers: [{ queue: "fresh-app-local-scheduler", max_retries: 5, dead_letter_queue: "fresh-app-local-scheduler-dlq" }],
    });
    expect(wrangler.vars).toEqual({
      APP_TEST_MODE: "false",
      FEATURE_TURNSTILE_ENABLED: "true",
      ICONIFY_API_ORIGIN: "https://api.iconify.design",
    });
  });
});

function createWorkspaceFixture() {
  const root = mkdtempSync(path.join(tmpdir(), "xsaas-create-app-"));
  fixtures.push(root);

  const files = {
    "package.json": JSON.stringify({ name: "xsaas-fixture", private: true, type: "module" }, null, 2),
    "tsconfig.json": JSON.stringify({
      files: [],
      references: [
        { path: "./apps/example/tsconfig.json" },
        { path: "./apps/fieldnotes/tsconfig.json" },
      ],
    }, null, 2),
    "apps/example/package.json": JSON.stringify({
      name: "@xsaas-app/example",
      private: true,
      type: "module",
      xsaas: {
        id: "example",
        billingCatalog: false,
        ports: { host: 4410, client: 4411, admin: 4412 },
        migrations: "db/migrations",
        projectName: "lumen-example",
        legacyCatalogRoot: "old/catalog",
        legacyBindingsPath: "old/bindings.json",
      },
      scripts: {
        dev: "node ../../packages/tooling/src/application/command.mjs --app example dev",
        build: "node ../../packages/tooling/src/application/command.mjs --app example build",
      },
    }, null, 2),
    "apps/example/tsconfig.json": JSON.stringify({ compilerOptions: { noEmit: true } }, null, 2),
    "apps/example/config/constants.ts": [
      'export const { SITE_NAME, SITE_URL, SITE_DOMAIN } = createApplicationSiteIdentity({',
      '  siteName: "Lumen Library",',
      '  siteUrl: getSiteUrl("https://lumen.example.invalid"),',
      '});',
      'export const SESSION_COOKIE_NAME = "lumen_library_session";',
      'export const AUTH_SESSION_PRESENT_COOKIE_NAME = "lumen_library_session_present";',
    ].join("\n"),
    "apps/example/tests/unit/capability-closure.test.ts": "export {};\n",
    "apps/example/host/package.json": JSON.stringify({ name: "@xsaas-app/example-host", private: true }, null, 2),
    "apps/example/client/package.json": JSON.stringify({ name: "@xsaas-app/example-client", private: true }, null, 2),
    "apps/example/admin/package.json": JSON.stringify({ name: "@xsaas-app/example-admin", private: true }, null, 2),
    "apps/example/server/package.json": JSON.stringify({ name: "@xsaas-app/example-server", private: true }, null, 2),
    "apps/example/host/wrangler.jsonc": [
      "{",
      "  // local template comment",
      '  "name": "lumen-example",',
      '  "d1_databases": [{ "binding": "D1_DB", "database_name": "lumen-example-db", "database_id": "00000000-0000-0000-0000-000000000002" }],',
      '  "kv_namespaces": [{ "binding": "KV_STORE", "id": "00000000000000000000000000000002" }],',
      '  "r2_buckets": [{ "binding": "R2_BUCKET", "bucket_name": "lumen-example-media" }],',
      "}",
    ].join("\n"),
    "apps/example/host/.env.example": "NEXT_PUBLIC_SITE_URL=http://localhost:4410\n",
    "apps/example/host/.env": "SECRET=should-not-copy\n",
    "apps/example/host/.env.local": "LOCAL_SECRET=should-not-copy\n",
    "apps/example/.env": "ROOT_SECRET=should-not-copy\n",
    "apps/example/.build/host/index.js": "export {};\n",
    "apps/example/.cache/cloudflare/state.sqlite": "binary",
    "apps/example/node_modules/pkg/index.js": "export {};\n",
    "apps/example/.wrangler/tmp/file.txt": "tmp",
    "apps/example/generated/i18n/messages.ts": "export {};\n",
    "apps/example/release.json": JSON.stringify({ app: "example" }),
    "apps/example/clients/client.config.json": JSON.stringify({
      product: "Lumen Library",
      version: "0.1.0",
      sdkPackage: "@lumen-library/sdk",
      cliPackage: "@lumen-library/cli",
      command: "lumen-library",
      envPrefix: "LUMEN_LIBRARY",
      configDirectory: "lumen-library",
      admin: {
        sdkPackage: "@lumen-library/admin-sdk",
        cliPackage: "@lumen-library/admin-cli",
        command: "lumen-library-admin",
        envPrefix: "LUMEN_LIBRARY_ADMIN",
        configDirectory: "lumen-library-admin",
      },
    }, null, 2),
    "apps/example/clients/README.md": "# Clients\n",
    "apps/example/clients/sdk/index.ts": "export {};\n",
    "apps/example/clients/cli/index.ts": "export {};\n",
    "apps/example/clients/admin-sdk/index.ts": "export {};\n",
    "apps/example/clients/admin-cli/index.ts": "export {};\n",
    "apps/fieldnotes/package.json": JSON.stringify({
      name: "@xsaas-app/fieldnotes",
      private: true,
      type: "module",
      xsaas: {
        id: "fieldnotes",
        billingCatalog: false,
        ports: { host: 4420, client: 4421, admin: 4422 },
        migrations: "db/migrations",
        projectName: "fieldnotes",
      },
    }, null, 2),
  };

  for (const [relativePath, content] of Object.entries(files)) {
    const fullPath = path.join(root, relativePath);
    mkdirSync(path.dirname(fullPath), { recursive: true });
    writeFileSync(fullPath, content, "utf8");
  }

  return root;
}
