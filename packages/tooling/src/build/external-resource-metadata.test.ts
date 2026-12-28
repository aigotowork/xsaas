import { resolveApplicationContext } from "../application/context.mjs";
/** @aiPurpose Verify deployment resource identities, environment selection and the build allowlist without cloud access. */
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import {
  projectExternalResourceMetadata,
  readExternalResourceMetadata,
} from "./external-resource-metadata";

describe("external resource metadata projection", () => {
  test("projects custom project resources and excludes every unrelated configuration field", () => {
    const metadata = projectExternalResourceMetadata({
      config: {
        name: "custom-project",
        account_id: "account-excluded",
        routes: [{ pattern: "app.example.org/*", zone_name: "example.org" }],
        vars: { SECRET_TOKEN: "vars-excluded", SITE_URL: "https://app.example.org" },
        secrets: { required: ["secret-name-excluded"] },
        d1_databases: [{ binding: "DATA", database_id: "database-custom", database_name: "custom-data", migrations_dir: "migrations-excluded" }],
        kv_namespaces: [{ binding: "CACHE", id: "namespace-custom", preview_id: "preview-excluded" }],
        r2_buckets: [{ binding: "FILES", bucket_name: "custom-files", preview_bucket_name: "bucket-preview-excluded" }],
        queues: {
          producers: [{ binding: "JOBS", queue: "custom-jobs", delivery_delay: 17 }],
          consumers: [{ queue: "custom-jobs", max_retries: 9 }],
        },
        images: { binding: "PHOTO" },
        send_email: [{ name: "MAIL", destination_address: "destination-excluded@example.org" }],
      },
    });

    expect(metadata).toStrictEqual({
      workerName: "custom-project",
      zoneName: "example.org",
      databases: [{ id: "database-custom", name: "custom-data", bindings: ["DATA"] }],
      namespaces: [{ id: "namespace-custom", bindings: ["CACHE"] }],
      buckets: [{ name: "custom-files", bindings: ["FILES"] }],
      queues: [{ name: "custom-jobs", bindings: ["JOBS"] }],
      images: true,
      email: true,
    });
    expect(JSON.stringify(metadata)).not.toContain("excluded");
  });

  test("merges database, bucket and queue aliases while retaining raw KV references for the resolver", () => {
    const config = {
      d1_databases: [
        { binding: "DATA", database_id: "same-db" },
        { binding: "DATA_ALIAS", database_id: "same-db", database_name: "shared-db" },
        { binding: "DATA_ALIAS", database_name: "shared-db" },
        { binding: "NAME_ONLY", database_name: "unprovisioned-db" },
        { binding: "NAME_ALIAS", database_name: "unprovisioned-db" },
      ],
      kv_namespaces: [{ binding: "CACHE", id: "same-kv" }, { binding: "AUTH_STORE", id: "same-kv" }],
      r2_buckets: [{ binding: "FILES", bucket_name: "shared-files" }, { binding: "FILES_ALIAS", bucket_name: "shared-files" }],
      queues: {
        producers: [{ binding: "JOBS", queue: "shared-jobs" }, { binding: "JOBS_ALIAS", queue: "shared-jobs" }],
        consumers: [{ queue: "shared-jobs" }, { queue: "consumer-only" }],
      },
    };
    const original = structuredClone(config);
    const metadata = projectExternalResourceMetadata({ config });

    expect(metadata.databases).toStrictEqual([
      { id: "same-db", name: "shared-db", bindings: ["DATA", "DATA_ALIAS"] },
      { name: "unprovisioned-db", bindings: ["NAME_ONLY", "NAME_ALIAS"] },
    ]);
    expect(metadata.namespaces).toStrictEqual([
      { id: "same-kv", bindings: ["CACHE"] },
      { id: "same-kv", bindings: ["AUTH_STORE"] },
    ]);
    expect(metadata.buckets).toStrictEqual([{ name: "shared-files", bindings: ["FILES", "FILES_ALIAS"] }]);
    expect(metadata.queues).toStrictEqual([
      { name: "shared-jobs", bindings: ["JOBS", "JOBS_ALIAS"] },
      { name: "consumer-only", bindings: [] },
    ]);
    expect(config).toStrictEqual(original);
  });

  test("projects consumer dead_letter_queue alongside the primary queue", () => {
    const metadata = projectExternalResourceMetadata({
      config: {
        account_id: "acct-1",
        vars: {
          CLOUDFLARE_QUEUE_IDS: JSON.stringify([
            { accountId: "acct-1", name: "app-scheduler", id: "q-primary" },
            { accountId: "acct-1", name: "app-scheduler-dlq", id: "q-dlq" },
          ]),
        },
        queues: {
          producers: [{ binding: "SCHEDULER_QUEUE", queue: "app-scheduler" }],
          consumers: [{ queue: "app-scheduler", dead_letter_queue: "app-scheduler-dlq" }],
        },
      },
    });

    expect(metadata.queues).toStrictEqual([
      { name: "app-scheduler", bindings: ["SCHEDULER_QUEUE"], id: "q-primary", accountId: "acct-1" },
      { name: "app-scheduler-dlq", bindings: [], id: "q-dlq", accountId: "acct-1" },
    ]);
  });

  test("keeps different database IDs separate even when names match", () => {
    const metadata = projectExternalResourceMetadata({ config: {
      d1_databases: [
        { binding: "FIRST", database_id: "first-db", database_name: "same-name" },
        { binding: "SECOND", database_id: "second-db", database_name: "same-name" },
      ],
    } });
    expect(metadata.databases).toHaveLength(2);
  });

  test("merges sparse database identities connected by a later complete reference", () => {
    const metadata = projectExternalResourceMetadata({ config: {
      d1_databases: [
        { binding: "BY_ID", database_id: "shared-id" },
        { binding: "BY_NAME", database_name: "shared-name" },
        { binding: "COMPLETE", database_id: "shared-id", database_name: "shared-name" },
      ],
    } });
    expect(metadata.databases).toHaveLength(1);
    expect(metadata.databases[0]).toMatchObject({ id: "shared-id", name: "shared-name" });
    expect(new Set(metadata.databases[0].bindings)).toEqual(new Set(["BY_ID", "BY_NAME", "COMPLETE"]));
  });

  test("keeps absent identities missing and never substitutes preview resources or binding names", () => {
    const metadata = projectExternalResourceMetadata({ config: {
      name: "  ",
      d1_databases: [{ binding: "DATA", preview_database_id: "preview-db" }, { binding: "OTHER" }],
      kv_namespaces: [{ binding: "CACHE", preview_id: "preview-kv" }, { binding: "OTHER_CACHE", id: " " }],
      r2_buckets: [{ binding: "FILES", preview_bucket_name: "preview-files" }],
      queues: { producers: [{ binding: "JOBS" }] },
    } });
    expect(metadata).toStrictEqual({
      databases: [{ bindings: ["DATA"] }, { bindings: ["OTHER"] }],
      namespaces: [{ bindings: ["CACHE"] }, { bindings: ["OTHER_CACHE"] }],
      buckets: [{ bindings: ["FILES"] }],
      queues: [{ bindings: ["JOBS"] }],
      images: false,
      email: false,
    });
  });

  test("supports deployments with no resources", () => {
    expect(projectExternalResourceMetadata({ config: {} })).toStrictEqual({
      databases: [], namespaces: [], buckets: [], queues: [], images: false, email: false,
    });
  });

  test("projects only one setup identity matching the selected account and configured Queue name", () => {
    const accountId = "a".repeat(32);
    const id = "b".repeat(32);
    const config = {
      account_id: accountId,
      vars: { CLOUDFLARE_QUEUE_IDS: JSON.stringify([
        { accountId, name: "fork-jobs", id, secret: "private-canary" },
        { accountId, name: "unbound-queue", id: "c".repeat(32) },
        { accountId: "d".repeat(32), name: "other-account-jobs", id: "e".repeat(32) },
      ]) },
      queues: { producers: [{ binding: "JOBS", queue: "fork-jobs" }, { binding: "OTHER", queue: "other-account-jobs" }] },
    };
    const metadata = projectExternalResourceMetadata({ config });
    expect(metadata.queues).toEqual([
      { accountId, id, name: "fork-jobs", bindings: ["JOBS"] },
      { name: "other-account-jobs", bindings: ["OTHER"] },
    ]);
    expect(JSON.stringify(metadata)).not.toContain("canary");
    expect(JSON.stringify(metadata)).not.toContain("unbound-queue");
  });

  test.each(["malformed", "{}", "null", '[{"name":"fork-jobs"}]', '[null,42,"unsafe"]'])("invalid Queue identity metadata %j retains configured display identity", (value) => {
    const metadata = projectExternalResourceMetadata({ config: {
      vars: { CLOUDFLARE_QUEUE_IDS: value },
      queues: { producers: [{ binding: "JOBS", queue: "fork-jobs" }] },
    } });
    expect(metadata.queues).toEqual([{ name: "fork-jobs", bindings: ["JOBS"] }]);
  });

  test("duplicate setup identities cannot choose an arbitrary Queue ID", () => {
    const accountId = "a".repeat(32);
    const metadata = projectExternalResourceMetadata({ config: {
      account_id: accountId,
      vars: { CLOUDFLARE_QUEUE_IDS: JSON.stringify([
        { accountId, name: "fork-jobs", id: "b".repeat(32) },
        { accountId, name: "fork-jobs", id: "c".repeat(32) },
      ]) },
      queues: { consumers: [{ queue: "fork-jobs" }] },
    } });
    expect(metadata.queues).toEqual([{ name: "fork-jobs", bindings: [] }]);
  });

  test("retains R2 jurisdiction and keeps same-name buckets in different regions separate", () => {
    const metadata = projectExternalResourceMetadata({ config: {
      r2_buckets: [
        { binding: "DEFAULT", bucket_name: "shared-files" },
        { binding: "EU", bucket_name: "shared-files", jurisdiction: "eu" },
        { binding: "EU_ALIAS", bucket_name: "shared-files", jurisdiction: "eu" },
        { binding: "FEDRAMP", bucket_name: "shared-files", jurisdiction: "fedramp" },
        { binding: "UNKNOWN", bucket_name: "shared-files", jurisdiction: "future-region" },
      ],
    } });
    expect(metadata.buckets).toStrictEqual([
      { name: "shared-files", bindings: ["DEFAULT"] },
      { name: "shared-files", jurisdiction: "eu", bindings: ["EU", "EU_ALIAS"] },
      { name: "shared-files", jurisdiction: "fedramp", bindings: ["FEDRAMP"] },
      { name: "shared-files", jurisdiction: "future-region", bindings: ["UNKNOWN"] },
    ]);
  });

  test("uses explicit zone names from singular or repeated routes", () => {
    expect(projectExternalResourceMetadata({ config: {
      route: { pattern: "app.example.org/*", zone_name: "example.org" },
      routes: [{ pattern: "api.example.org/*", zone_name: "example.org" }],
    } }).zoneName).toBe("example.org");
  });

  test("does not infer a DNS zone from hostnames, zone IDs or ambiguous zone names", () => {
    for (const routes of [
      [{ pattern: "app.example.org", custom_domain: true }],
      [{ pattern: "app.example.org/*", zone_id: "zone-id" }],
      ["app.example.org/*"],
      [{ pattern: "app.example.org/*", zone_name: "example.org" }, { pattern: "app.example.net/*", zone_name: "example.net" }],
    ]) {
      expect(projectExternalResourceMetadata({ config: { routes } })).not.toHaveProperty("zoneName");
    }
  });
});

describe("external resource metadata build reader", () => {
  let root: string;

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "external-resource-metadata-"));
    vi.stubEnv("CLOUDFLARE_ENV", undefined);
    vi.stubEnv("CLOUDFLARE_VITE_WRANGLER_CONFIG_PATH", undefined);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    rmSync(root, { recursive: true, force: true });
  });

  test("reads commented JSONC with trailing commas through the native Wrangler parser", () => {
    writeFileSync(join(root, "wrangler.jsonc"), '{ // project configuration\n "name": "custom-project", "kv_namespaces": [{"binding":"CACHE", "id":"namespace-custom"}], }');
    expect(readExternalResourceMetadata({ mode: "production", context: { ...resolveApplicationContext(), hostRoot: root } })).toMatchObject({
      workerName: "custom-project", namespaces: [{ id: "namespace-custom", bindings: ["CACHE"] }],
    });
  });

  test("reads an explicit R2 jurisdiction from the selected native configuration", () => {
    writeFileSync(join(root, "wrangler.jsonc"), JSON.stringify({
      r2_buckets: [{ binding: "FILES", bucket_name: "regional-files", jurisdiction: "eu" }],
    }));
    expect(readExternalResourceMetadata({ mode: "production", context: { ...resolveApplicationContext(), hostRoot: root } }).buckets).toStrictEqual([
      { name: "regional-files", jurisdiction: "eu", bindings: ["FILES"] },
    ]);
  });

  test("Vite mode selects dotenv files while CLOUDFLARE_ENV selects Wrangler resources", () => {
    writeFixture({ root });
    writeFileSync(join(root, ".env.preview"), "CLOUDFLARE_ENV=blue\n");
    expect(readExternalResourceMetadata({ mode: "preview", context: { ...resolveApplicationContext(), hostRoot: root } })).toStrictEqual({
      workerName: "custom-project-blue",
      zoneName: "example.org",
      databases: [],
      namespaces: [{ id: "blue-namespace", bindings: ["BLUE_CACHE"] }],
      buckets: [], queues: [], images: false, email: false,
    });
  });

  test("process environment overrides dotenv and explicitly named Workers keep their name", () => {
    writeFixture({ root });
    writeFileSync(join(root, ".env.production"), "CLOUDFLARE_ENV=blue\n");
    vi.stubEnv("CLOUDFLARE_ENV", "green");
    expect(readExternalResourceMetadata({ mode: "production", context: { ...resolveApplicationContext(), hostRoot: root } })).toMatchObject({
      workerName: "explicit-green", namespaces: [{ id: "green-namespace", bindings: ["GREEN_CACHE"] }],
    });
  });

  test("does not inherit a different deployment's setup Queue IDs", () => {
    const accountId = "a".repeat(32);
    writeFileSync(join(root, "wrangler.jsonc"), JSON.stringify({
      account_id: accountId,
      vars: { CLOUDFLARE_QUEUE_IDS: JSON.stringify([{ accountId, name: "base-jobs", id: "b".repeat(32) }]) },
      queues: { producers: [{ binding: "JOBS", queue: "base-jobs" }] },
      env: { preview: { queues: { producers: [{ binding: "JOBS", queue: "preview-jobs" }] } } },
    }));
    vi.stubEnv("CLOUDFLARE_ENV", "preview");
    expect(readExternalResourceMetadata({ mode: "production", context: { ...resolveApplicationContext(), hostRoot: root } }).queues).toEqual([{ name: "preview-jobs", bindings: ["JOBS"] }]);
  });

  test("Vite production mode does not implicitly select a Wrangler environment", () => {
    writeFixture({ root });
    expect(readExternalResourceMetadata({ mode: "production", context: { ...resolveApplicationContext(), hostRoot: root } })).toMatchObject({
      workerName: "custom-project", namespaces: [{ id: "base-namespace", bindings: ["BASE_CACHE"] }], images: true, email: true,
    });
  });

  test("honors an empty process selection over dotenv", () => {
    writeFixture({ root });
    writeFileSync(join(root, ".env.production"), "CLOUDFLARE_ENV=blue\n");
    vi.stubEnv("CLOUDFLARE_ENV", "");
    expect(readExternalResourceMetadata({ mode: "production", context: { ...resolveApplicationContext(), hostRoot: root } }).workerName).toBe("custom-project");
  });

  test("honors the Cloudflare Vite config path from dotenv and process precedence", () => {
    writeFixture({ root });
    writeFileSync(join(root, "alternate.jsonc"), JSON.stringify({ name: "dotenv-project" }));
    writeFileSync(join(root, "explicit.jsonc"), JSON.stringify({ name: "explicit-project" }));
    writeFileSync(join(root, ".env.production"), "CLOUDFLARE_VITE_WRANGLER_CONFIG_PATH=alternate.jsonc\n");
    expect(readExternalResourceMetadata({ mode: "production", context: { ...resolveApplicationContext(), hostRoot: root } }).workerName).toBe("dotenv-project");
    vi.stubEnv("CLOUDFLARE_VITE_WRANGLER_CONFIG_PATH", "explicit.jsonc");
    expect(readExternalResourceMetadata({ mode: "production", context: { ...resolveApplicationContext(), hostRoot: root } }).workerName).toBe("explicit-project");
  });

  test("rejects an unknown environment instead of falling back to top-level resources", () => {
    writeFixture({ root });
    vi.stubEnv("CLOUDFLARE_ENV", "missing");
    expect(() => readExternalResourceMetadata({ mode: "production", context: { ...resolveApplicationContext(), hostRoot: root } })).toThrow(/No environment found/);
  });

  test("rejects missing and malformed configuration rather than emitting guessed identities", () => {
    expect(() => readExternalResourceMetadata({ mode: "production", context: { ...resolveApplicationContext(), hostRoot: root } })).toThrow(/No Wrangler configuration/);
    writeFileSync(join(root, "wrangler.jsonc"), '{ "name": ');
    expect(() => readExternalResourceMetadata({ mode: "production", context: { ...resolveApplicationContext(), hostRoot: root } })).toThrow();
  });
});

function writeFixture({ root }: { root: string }): void {
  writeFileSync(join(root, "wrangler.jsonc"), JSON.stringify({
    name: "custom-project",
    routes: [{ pattern: "app.example.org/*", zone_name: "example.org" }],
    vars: { SECRET_TOKEN: "excluded" },
    d1_databases: [{ binding: "BASE_DATA", database_name: "base-data", database_id: "base-database" }],
    kv_namespaces: [{ binding: "BASE_CACHE", id: "base-namespace" }],
    r2_buckets: [{ binding: "BASE_FILES", bucket_name: "base-files", jurisdiction: "eu" }],
    queues: { producers: [{ binding: "BASE_JOBS", queue: "base-jobs" }], consumers: [{ queue: "base-jobs" }] },
    images: { binding: "IMAGES" },
    send_email: [{ name: "MAIL" }],
    env: {
      blue: { kv_namespaces: [{ binding: "BLUE_CACHE", id: "blue-namespace" }] },
      green: { name: "explicit-green", kv_namespaces: [{ binding: "GREEN_CACHE", id: "green-namespace" }] },
    },
  }));
}
