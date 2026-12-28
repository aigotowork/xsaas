import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { parse } from "jsonc-parser";

vi.mock("node:fs", async (importOriginal) => {
  const originalFs = await importOriginal();
  return { ...originalFs, readFileSync: vi.fn(originalFs.readFileSync), writeFileSync: vi.fn() };
});

import { resolveApplicationContext } from "../../application/context.mjs";
import { getSetupDefaults, parseSetupOptions, projectResourceReset, updateProjectConstants, validateSetupTarget, writeProjectConfig } from "../config.ts";

const nativeFs = await vi.importActual("node:fs");
const APPLICATION = resolveApplicationContext();
const TARGET = { projectName: "sample-app", hostname: "app.example.com", repository: "sample-owner/sample-app", email: "owner@example.com" };
const CONSTANTS = `export const SITE_NAME = "old-app";
export const SITE_URL = getSiteUrl("https://old.example.com");
export const GITHUB_REPO_URL = "https://github.com/old-owner/old-app";
export const UNRELATED = "keep this";
`;
const WORKSPACE = { packageName: "old-app", constantsContent: CONSTANTS, wrangler: { routes: [{ pattern: "old.example.com", custom_domain: true }], vars: { EMAIL_REPLY_TO: "old@example.com" } }, localEnv: {} };

beforeEach(() => {
  vi.resetAllMocks();
  readFileSync.mockImplementation(nativeFs.readFileSync);
});

describe("setup inputs", () => {
  test("resolves explicit inputs above environment and current project config", () => {
    const defaults = getSetupDefaults({ options: parseSetupOptions({ argv: [] }), env: { SETUP_GOOGLE_CLIENT: "" }, workspace: WORKSPACE, githubLogin: "another-owner" });
    expect(defaults).toEqual({ project: "old-app", domain: "old.example.com", repo: "old-owner/old-app", email: "old@example.com", googleClient: "" });
    const environment = { SETUP_PROJECT: "env-app", SETUP_DOMAIN: "env.example.com", SETUP_REPO: "env-owner/env-app", SETUP_EMAIL: "env@example.com", SETUP_GOOGLE_CLIENT: "./env-client.json" };
    expect(getSetupDefaults({ options: parseSetupOptions({ argv: [] }), env: environment, workspace: WORKSPACE })).toEqual({ project: "env-app", domain: "env.example.com", repo: "env-owner/env-app", email: "env@example.com", googleClient: "./env-client.json" });
    const explicit = getSetupDefaults({ options: parseSetupOptions({ argv: ["--project", TARGET.projectName, "--domain", TARGET.hostname, "--repo", TARGET.repository, "--email", TARGET.email, "--google-client", "./cli-client.json"] }), env: environment, workspace: WORKSPACE });
    expect(explicit).toEqual({ project: TARGET.projectName, domain: TARGET.hostname, repo: TARGET.repository, email: TARGET.email, googleClient: "./cli-client.json" });
  });

  test("does not guess between multiple configured domains", () => {
    const workspace = { ...WORKSPACE, wrangler: { routes: [{ pattern: "one.example.com", custom_domain: true }, { pattern: "two.example.com", custom_domain: true }] } };
    const defaults = getSetupDefaults({ options: parseSetupOptions({ argv: [] }), env: { SETUP_GOOGLE_CLIENT: "" }, workspace });
    expect(defaults.domain).toBe("");
    expect(() => validateSetupTarget(defaults)).toThrow(/hostname/);
  });

  test("changing projects requires a new domain and defaults to a separate GitHub repository", () => {
    const defaults = getSetupDefaults({ options: parseSetupOptions({ argv: ["--project", TARGET.projectName] }), env: { SETUP_GOOGLE_CLIENT: "" }, workspace: WORKSPACE, githubLogin: "sample-owner" });
    expect(defaults.domain).toBe("");
    expect(defaults.repo).toBe(TARGET.repository);
    expect(() => validateSetupTarget(defaults)).toThrow(/hostname/);
  });

  test("rejects ambiguous modes, unknown flags and positional values", () => {
    for (const argv of [["--check", "--yes"], ["--unknown"], ["anything"], ["--project"]]) {
      expect(() => parseSetupOptions({ argv })).toThrow();
    }
    expect(parseSetupOptions({ argv: ["--help"] }).help).toBe(true);
  });

  test("distinguishes explicit Stripe choices from inference", () => {
    expect(parseSetupOptions({ argv: [] }).stripe).toBeUndefined();
    expect(parseSetupOptions({ argv: ["--stripe"] }).stripe).toBe(true);
    expect(parseSetupOptions({ argv: ["--no-stripe"] }).stripe).toBe(false);
  });

  test("normalizes a valid target without passing URL components to resource APIs", () => {
    expect(validateSetupTarget({ project: "SAMPLE-APP", domain: "https://APP.EXAMPLE.COM/", repo: TARGET.repository, email: TARGET.email })).toEqual(TARGET);
  });

  test.each(["http://app.example.com", "app.example.com/path", "app.example.com?x=1", "app.example.com:8787", "user:password@app.example.com", "127.0.0.1", "[::ffff:192.168.0.1]", "foo_bar.example.com", "-bad.example.com", "localhost"])("rejects an unsuitable production domain: %s", (domain) => {
    expect(() => validateSetupTarget({ project: TARGET.projectName, domain, repo: TARGET.repository, email: TARGET.email })).toThrow();
  });

  test("bounds resource names and requires a repository and reply-to address", () => {
    const input = { project: TARGET.projectName, domain: TARGET.hostname, repo: TARGET.repository, email: TARGET.email };
    for (const overrides of [{ project: "a".repeat(54) }, { project: "bad_project" }, { repo: "https://github.com/example/app" }, { email: "not-an-email" }]) {
      expect(() => validateSetupTarget({ ...input, ...overrides })).toThrow();
    }
  });
});

describe("project configuration", () => {
  test("isolates a new project's catalog, widget and Analytics while retaining reusable application credentials", () => {
    const env = { STRIPE_SECRET_KEY: "sk_test_synthetic", NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: "pk_test_synthetic", GOOGLE_CLIENT_SECRET: "synthetic-google-secret", STRIPE_PRICE_PRO: "price_old", STRIPE_PORTAL_CONFIG_ID: "bpc_old", STRIPE_WEBHOOK_SECRET: "whsec_old", TURNSTILE_SECRET_KEY: "widget-old-secret", NEXT_PUBLIC_TURNSTILE_SITE_KEY: "widget-old-key", FEATURE_ANALYTICS_ENABLED: "true", GOOGLE_ANALYTICS_MEASUREMENT_ID: "G-PARENT1234", GOOGLE_ANALYTICS_PROPERTY_ID: "123456789", GOOGLE_ANALYTICS_API_SECRET: "analytics-old-secret" };
    const workspace = { ...WORKSPACE, wrangler: { vars: { STRIPE_PRICE_PRO: "price_old", STRIPE_PORTAL_CONFIG_ID: "bpc_old", GOOGLE_CLIENT_ID: "public-client-id", FEATURE_ANALYTICS_ENABLED: "true", GOOGLE_ANALYTICS_MEASUREMENT_ID: "G-PARENT1234", GOOGLE_ANALYTICS_PROPERTY_ID: "123456789", GOOGLE_ANALYTICS_API_SECRET: "misplaced-old-secret" } } };
    const reset = projectResourceReset({ workspace, target: TARGET, env });
    expect(reset.env).toEqual({ STRIPE_PRICE_PRO: "", STRIPE_PORTAL_CONFIG_ID: "", STRIPE_WEBHOOK_SECRET: "", TURNSTILE_SECRET_KEY: "", NEXT_PUBLIC_TURNSTILE_SITE_KEY: "", GOOGLE_ANALYTICS_PROPERTY_ID: "", FEATURE_ANALYTICS_ENABLED: "false", GOOGLE_ANALYTICS_MEASUREMENT_ID: "", GOOGLE_ANALYTICS_API_SECRET: "" });
    expect(reset.wrangler).toEqual([{ path: ["vars", "STRIPE_PRICE_PRO"], value: undefined }, { path: ["vars", "STRIPE_PORTAL_CONFIG_ID"], value: undefined }, { path: ["vars", "GOOGLE_ANALYTICS_PROPERTY_ID"], value: undefined }, { path: ["vars", "FEATURE_ANALYTICS_ENABLED"], value: "false" }, { path: ["vars", "GOOGLE_ANALYTICS_MEASUREMENT_ID"], value: undefined }, { path: ["vars", "GOOGLE_ANALYTICS_API_SECRET"], value: undefined }]);
    expect(env.STRIPE_PRICE_PRO).toBe("price_old");
    expect(reset.env.STRIPE_SECRET_KEY).toBeUndefined();
    expect(reset.env.GOOGLE_CLIENT_SECRET).toBeUndefined();
  });

  test("keeps explicitly configured resources eligible for reruns of the same project", () => {
    expect(projectResourceReset({ workspace: { ...WORKSPACE, packageName: TARGET.projectName }, target: TARGET, env: { STRIPE_PRICE_PRO: "price_legacy", FEATURE_ANALYTICS_ENABLED: "true", GOOGLE_ANALYTICS_MEASUREMENT_ID: "G-SYNTHETIC1", GOOGLE_ANALYTICS_PROPERTY_ID: "123456789", GOOGLE_ANALYTICS_API_SECRET: "private-mp-sentinel" } })).toEqual({ env: {}, wrangler: [] });
  });

  test("keeps JSONC comments and unrelated binding options", () => {
    const content = `{
      // Keep queue batching and migrations in a fork.
      "queues": { "consumers": [{ "queue": "old", "max_batch_size": 7 }] },
      "migrations": [{ "tag": "v1", "new_sqlite_classes": ["Existing"] }],
    }`;
    const packagePath = resolve(APPLICATION.appRoot, "package.json");
    const constantsPath = resolve(APPLICATION.configRoot, "constants.ts");
    const manifest = JSON.parse(nativeFs.readFileSync(packagePath, "utf8"));
    readFileSync.mockImplementation((file, options) => {
      if (file === APPLICATION.wranglerConfigPath) {
        return content;
      }
      if (file === constantsPath) {
        return CONSTANTS;
      }
      return nativeFs.readFileSync(file, options);
    });
    writeProjectConfig({ target: TARGET, updates: [{ path: ["queues", "consumers", 0, "queue"], value: "sample-app-scheduler" }, { path: ["vars", "CLOUDFLARE_ACCOUNT_ID"], value: "account-id" }] });
    const updated = writeFileSync.mock.calls.find(([path]) => path.endsWith("wrangler.jsonc"))[1];
    expect(updated).toContain("// Keep queue batching and migrations");
    expect(parse(updated)).toEqual({ queues: { consumers: [{ queue: "sample-app-scheduler", max_batch_size: 7 }] }, migrations: [{ tag: "v1", new_sqlite_classes: ["Existing"] }], vars: { CLOUDFLARE_ACCOUNT_ID: "account-id" } });
    expect(writeFileSync.mock.calls.map(([file]) => file)).toEqual([APPLICATION.wranglerConfigPath, packagePath, constantsPath]);
    const writtenManifest = writeFileSync.mock.calls.find(([file]) => file === packagePath)[1];
    expect(parse(writtenManifest)).toEqual({ ...manifest, xsaas: { ...manifest.xsaas, projectName: TARGET.projectName } });
    const writtenConstants = writeFileSync.mock.calls.find(([file]) => file === constantsPath)[1];
    expect(writtenConstants).toBe(updateProjectConstants({ content: CONSTANTS, target: TARGET }));
  });

  test("updates the fork production origin while retaining the shared runtime resolver", () => {
    const updated = updateProjectConstants({ content: CONSTANTS, target: TARGET });
    expect(updated).toContain(`SITE_NAME = "${TARGET.projectName}"`);
    expect(updated).toContain(`"https://${TARGET.hostname}"`);
    expect(updated).toContain(`"https://github.com/${TARGET.repository}"`);
    expect(updated).toContain(`SITE_URL = getSiteUrl("https://${TARGET.hostname}")`);
    expect(updated).toContain('UNRELATED = "keep this"');
    expect(updateProjectConstants({ content: updated, target: TARGET })).toBe(updated);
  });

  test("updates an application identity without requiring a GitHub display field", () => {
    const content = 'export const { SITE_NAME, SITE_URL } = createApplicationSiteIdentity({ siteName: "Library", siteUrl: getSiteUrl("https://library.example.invalid") });';
    const updated = updateProjectConstants({ content, target: TARGET });
    expect(updated).toContain(`siteName: "${TARGET.projectName}"`);
    expect(updated).toContain(`getSiteUrl("https://${TARGET.hostname}")`);
    expect(updated).not.toContain("githubRepoUrl");
    expect(updated).not.toContain("GITHUB_REPO_URL");
  });

  test("fails on an unrecognized constants file before attempting a rewrite", () => {
    expect(() => updateProjectConstants({ content: 'export const SITE_NAME = "custom";', target: TARGET })).toThrow(/no longer matches/);
  });
});
