import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { CONFIG_VARIABLE_DEFINITIONS } from "@xsaas/app/config/definitions.ts";
import { isAnalyticsSetupDefinition } from "../configuration.ts";

const mocks = vi.hoisted(() => ({ readWorkspaceConfig: vi.fn(), writeProjectConfig: vi.fn(), runCommand: vi.fn(), promptLine: vi.fn(), promptSecret: vi.fn(), inspectCloudflare: vi.fn(), applyCloudflare: vi.fn(), createSetupDatabase: vi.fn(), inspectAdministrator: vi.fn(), applyAdministrator: vi.fn(), inspectIntegrations: vi.fn(), applyIntegrations: vi.fn(), inspectStripe: vi.fn(), applyStripe: vi.fn(), upsertEnvVars: vi.fn() }));
vi.mock("../runtime.ts", () => ({ runCommand: mocks.runCommand, promptLine: mocks.promptLine, promptSecret: mocks.promptSecret }));
vi.mock("../cloudflare.ts", () => ({ inspectCloudflare: mocks.inspectCloudflare, applyCloudflare: mocks.applyCloudflare, createSetupDatabase: mocks.createSetupDatabase }));
vi.mock("../admin.ts", () => ({ inspectAdministrator: mocks.inspectAdministrator, applyAdministrator: mocks.applyAdministrator }));
vi.mock("../integrations.ts", () => ({ inspectIntegrations: mocks.inspectIntegrations, applyIntegrations: mocks.applyIntegrations }));
vi.mock("../billing.ts", async (importOriginal) => ({ ...await importOriginal(), inspectStripe: mocks.inspectStripe, applyStripe: mocks.applyStripe }));
vi.mock("../../utils/env-file.mjs", () => ({ upsertEnvVars: mocks.upsertEnvVars }));
vi.mock("../config.ts", async (importOriginal) => ({ ...await importOriginal(), readWorkspaceConfig: mocks.readWorkspaceConfig, writeProjectConfig: mocks.writeProjectConfig }));

import { runSetup } from "../command.ts";
import { resolveApplicationContext } from "../../application/context.mjs";
import { SETUP_COMMAND } from "../config.ts";

const TARGET = { projectName: "sample-app", hostname: "app.example.com", repository: "sample-owner/sample-app", email: "owner@example.com" };
const ARGS = ["--project", TARGET.projectName, "--domain", TARGET.hostname, "--repo", TARGET.repository, "--email", TARGET.email, "--google-client", ""];
const CONSTANTS = `export const SITE_NAME = "${TARGET.projectName}";
export const SITE_URL = getSiteUrl("https://${TARGET.hostname}");
export const GITHUB_REPO_URL = "https://github.com/${TARGET.repository}";`;
const PRIVATE_SENTINEL = "synthetic-private-key";
let output;
let terminalDescriptors;

function emptyChanges() {
  return { wrangler: [], env: {}, messages: [], manualActions: [] };
}

beforeEach(() => {
  vi.resetAllMocks();
  for (const name of ["CLOUDFLARE_API_TOKEN", "GOOGLE_CLIENT_SECRET", "TURNSTILE_SECRET_KEY", "STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET", "SETUP_STRIPE", "SETUP_ADMIN_EMAIL", "SETUP_ADMIN_PASSWORD"]) {
    vi.stubEnv(name, "");
  }
  for (const name of Object.keys(process.env).filter((key) => key.startsWith("STRIPE_") || key === "NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY")) {
    vi.stubEnv(name, "");
  }
  for (const definition of CONFIG_VARIABLE_DEFINITIONS) {
    if (definition.group === "features" || isAnalyticsSetupDefinition(definition)) {
      vi.stubEnv(definition.name, "");
    }
  }
  vi.stubEnv("FEATURE_TURNSTILE_ENABLED", "true");
  mocks.readWorkspaceConfig.mockReturnValue({ packageName: TARGET.projectName, constantsContent: CONSTANTS, wrangler: { vars: { GOOGLE_CLIENT_ID: "configured-public-id", FEATURE_TURNSTILE_ENABLED: "true" }, d1_databases: [{ binding: "D1_DB", database_name: `${TARGET.projectName}-db` }] }, localEnv: {} });
  mocks.runCommand.mockResolvedValue({ code: 0, stdout: "sample-owner", stderr: PRIVATE_SENTINEL });
  mocks.inspectCloudflare.mockResolvedValue({ accountId: "account-id", zoneId: "zone-id", messages: [], manualActions: [], checkActions: [] });
  mocks.inspectIntegrations.mockResolvedValue({ ...emptyChanges(), checkActions: [], github: { secretNames: ["CLOUDFLARE_API_TOKEN"] } });
  mocks.inspectStripe.mockReturnValue({ messages: [], manualActions: [], enabled: false });
  mocks.applyCloudflare.mockResolvedValue({ ...emptyChanges(), wrangler: [{ path: ["name"], value: TARGET.projectName }] });
  mocks.applyStripe.mockResolvedValue(emptyChanges());
  mocks.applyIntegrations.mockResolvedValue(emptyChanges());
  mocks.inspectAdministrator.mockResolvedValue({ status: "ready", needsPassword: false, messages: [], manualActions: [] });
  mocks.applyAdministrator.mockResolvedValue({ ...emptyChanges(), administrator: { status: "ready", code: "ready", needsPassword: false, messages: [], manualActions: [] } });
  mocks.createSetupDatabase.mockReturnValue(vi.fn());
  output = vi.spyOn(console, "log").mockImplementation(() => undefined);
});

afterEach(() => {
  if (terminalDescriptors) {
    for (const [stream, descriptor] of terminalDescriptors) {
      if (descriptor) {
        Object.defineProperty(stream, "isTTY", descriptor);
      } else {
        delete stream.isTTY;
      }
    }
    terminalDescriptors = undefined;
  }
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

function setTerminal(value) {
  terminalDescriptors = [process.stdin, process.stdout].map((stream) => [stream, Object.getOwnPropertyDescriptor(stream, "isTTY")]);
  for (const stream of [process.stdin, process.stdout]) {
    Object.defineProperty(stream, "isTTY", { value, configurable: true });
  }
}

describe("setup command boundaries", () => {
  test("help works without reading project configuration or authentication", async () => {
    mocks.readWorkspaceConfig.mockImplementation(() => { throw new Error("invalid project config"); });
    expect(await runSetup({ argv: ["--help"] })).toBe(0);
    expect(mocks.readWorkspaceConfig).not.toHaveBeenCalled();
    expect(mocks.runCommand).not.toHaveBeenCalled();
    expect(output.mock.calls.flat().join("\n")).toContain(`${SETUP_COMMAND} --check`);
  });

  test("check reports pending provider work without project or remote writes", async () => {
    mocks.inspectCloudflare.mockResolvedValue({ accountId: "account-id", zoneId: "zone-id", messages: [], manualActions: [], checkActions: ["Create the missing D1 resource."] });
    expect(await runSetup({ argv: ["--check", ...ARGS] })).toBe(2);
    expect(mocks.applyCloudflare).not.toHaveBeenCalled();
    expect(mocks.applyStripe).not.toHaveBeenCalled();
    expect(mocks.applyIntegrations).not.toHaveBeenCalled();
    expect(mocks.applyAdministrator).not.toHaveBeenCalled();
    expect(mocks.upsertEnvVars).not.toHaveBeenCalled();
    expect(mocks.writeProjectConfig).not.toHaveBeenCalled();
    expect(mocks.promptSecret).not.toHaveBeenCalled();
    expect(output.mock.calls.flat().join("\n")).toContain("missing D1");
  });

  test.each([
    ["--domain", "http://localhost:4310"],
    ["--repo", "owner/.."],
    ["--project", "../other"],
  ])("refuses an invalid %s before authentication or provider access", async (flag, value) => {
    await expect(runSetup({ argv: ["--check", ...ARGS, flag, value] })).rejects.toThrow();
    expect(mocks.runCommand).not.toHaveBeenCalled();
    expect(mocks.inspectCloudflare).not.toHaveBeenCalled();
    expect(mocks.inspectIntegrations).not.toHaveBeenCalled();
    expect(mocks.writeProjectConfig).not.toHaveBeenCalled();
  });

  test("requires an explicit Turnstile choice without inferring installed identity", async () => {
    vi.stubEnv("FEATURE_TURNSTILE_ENABLED", undefined);
    delete mocks.readWorkspaceConfig().wrangler.vars.FEATURE_TURNSTILE_ENABLED;
    await expect(runSetup({ argv: ["--check", ...ARGS] })).rejects.toThrow(/FEATURE_TURNSTILE_ENABLED/);
    expect(mocks.runCommand).not.toHaveBeenCalled();
    expect(mocks.inspectCloudflare).not.toHaveBeenCalled();
  });

  test("refuses an unrecognized identity projection before any provider access", async () => {
    mocks.readWorkspaceConfig().constantsContent = "export const identity = {};";
    await expect(runSetup({ argv: ["--check", ...ARGS] })).rejects.toThrow(/no longer matches/);
    expect(mocks.runCommand).not.toHaveBeenCalled();
    expect(mocks.inspectCloudflare).not.toHaveBeenCalled();
  });

  test("uses the canonical selected generator and explicit Wrangler target for finishing effects", async () => {
    const application = resolveApplicationContext();
    vi.stubEnv("AUTH_SECRET", "synthetic-auth-secret-at-least-32-characters");
    expect(await runSetup({ argv: ["--yes", ...ARGS] })).toBe(0);
    const commands = mocks.runCommand.mock.calls.map(([input]) => input);
    const typegen = commands.find((input) => input.args?.includes("cf-typegen"));
    expect(typegen.command).toBe(process.execPath);
    expect(typegen.args).toEqual([`${application.repoRoot}/packages/tooling/src/application/command.mjs`, "--app", application.id, "cf-typegen"]);
    for (const command of commands.filter((input) => input.args?.includes("migrations") || input.args?.includes("bulk"))) {
      expect(command.args).toEqual(expect.arrayContaining(["--config", application.wranglerConfigPath]));
    }
    expect(mocks.upsertEnvVars.mock.calls.some(([input]) => input.entries.some(([name, value]) => name === "SETUP_REPO" && value === TARGET.repository))).toBe(true);
  });

  test("check distinguishes fully synchronized configuration from missing credentials", async () => {
    expect(await runSetup({ argv: ["--check", ...ARGS] })).toBe(0);
    mocks.inspectStripe.mockReturnValue({ messages: [], manualActions: ["Supply Stripe test application keys."], enabled: false });
    expect(await runSetup({ argv: ["--check", ...ARGS] })).toBe(2);
    expect(output.mock.calls.flat().join("\n")).not.toContain(PRIVATE_SENTINEL);
  });

  test("new-project check clears even invalid inherited Analytics inputs before validation without writes", async () => {
    mocks.readWorkspaceConfig.mockReturnValue({ packageName: "parent-product", constantsContent: CONSTANTS, wrangler: { vars: {}, d1_databases: [] }, localEnv: {} });
    for (const definition of CONFIG_VARIABLE_DEFINITIONS.filter(isAnalyticsSetupDefinition)) {
      vi.stubEnv(definition.name, PRIVATE_SENTINEL);
    }
    expect(await runSetup({ argv: ["--check", ...ARGS] })).toBe(2);
    expect(mocks.inspectCloudflare.mock.calls[0][0].env).toMatchObject({ FEATURE_ANALYTICS_ENABLED: "false", GOOGLE_ANALYTICS_MEASUREMENT_ID: "", GOOGLE_ANALYTICS_PROPERTY_ID: "", GOOGLE_ANALYTICS_API_SECRET: "" });
    expect(output.mock.calls.flat().join("\n")).toContain("re-enter");
    expect(output.mock.calls.flat().join("\n")).not.toContain(PRIVATE_SENTINEL);
    expect(mocks.upsertEnvVars).not.toHaveBeenCalled();
    expect(mocks.writeProjectConfig).not.toHaveBeenCalled();
    expect(mocks.applyCloudflare).not.toHaveBeenCalled();
  });

  test("check separates missing input from applicable work and tells callers how to continue", async () => {
    mocks.inspectStripe.mockReturnValue({ messages: [], manualActions: ["Supply the browser Stripe key."], enabled: false });
    mocks.inspectIntegrations.mockResolvedValue({ ...emptyChanges(), checkActions: ["Copy the supplied Cloudflare token to GitHub."], github: { secretNames: [] } });
    expect(await runSetup({ argv: ["--check", ...ARGS] })).toBe(2);
    const report = output.mock.calls.flat().join("\n");
    expect(report).toContain("Inputs or account fixes needed:");
    expect(report).toContain("Setup can apply these changes:");
    expect(report).toContain("Saving .env alone does not update GitHub");
    expect(report).toContain(`Run ${SETUP_COMMAND} with the same target options`);
    expect(report).toContain(`Run ${SETUP_COMMAND} --check again`);
    expect(report).toContain("Exit 2 means setup is incomplete, not a crash");
    expect(mocks.applyIntegrations).not.toHaveBeenCalled();
  });

  test("explains optional S3 settings while keeping them local and values out of reports", async () => {
    mocks.readWorkspaceConfig.mockReturnValue({ packageName: TARGET.projectName, constantsContent: CONSTANTS, wrangler: { vars: { FEATURE_TURNSTILE_ENABLED: "true" }, d1_databases: [] }, localEnv: { CLOUDFLARE_S3_ACCESS_KEY: PRIVATE_SENTINEL, CLOUDFLARE_S3_SECRET_KEY: PRIVATE_SENTINEL, CLOUDFLARE_S3_ENDPOINT: PRIVATE_SENTINEL } });
    expect(await runSetup({ argv: ["--check", ...ARGS] })).toBe(0);
    const report = output.mock.calls.flat().join("\n");
    expect(report).toContain("R2_BUCKET Worker binding");
    expect(report).toContain("does not upload them to GitHub or Worker secrets");
    expect(report).not.toContain(PRIVATE_SENTINEL);
    expect(mocks.applyIntegrations).not.toHaveBeenCalled();
  });

  test.each(["create", "promote"])("check reports the pending %s administrator action without writing", async (status) => {
    mocks.inspectAdministrator.mockResolvedValue({ status, email: TARGET.email, needsPassword: status === "create", messages: [], manualActions: [] });
    expect(await runSetup({ argv: ["--check", ...ARGS, "--admin-email", TARGET.email] })).toBe(2);
    expect(output.mock.calls.flat().join("\n")).toContain("Initial administrator setup is pending");
    expect(mocks.applyAdministrator).not.toHaveBeenCalled();
    expect(mocks.promptSecret).not.toHaveBeenCalled();
    expect(mocks.upsertEnvVars).not.toHaveBeenCalled();
  });

  test("reuses configured public variables when composing provider inputs", async () => {
    await runSetup({ argv: ["--check", ...ARGS] });
    expect(mocks.inspectIntegrations.mock.calls[0][0].env.GOOGLE_CLIENT_ID).toBe("configured-public-id");
    expect(mocks.inspectIntegrations.mock.calls[0][0].env.NEXT_PUBLIC_SITE_URL).toBe(`https://${TARGET.hostname}`);
  });

  test.each([["--stripe", "false", "true"], ["--no-stripe", "true", "false"]])("%s overrides the environment before inspection", async (flag, configured, expected) => {
    vi.stubEnv("SETUP_STRIPE", configured);
    await runSetup({ argv: ["--check", ...ARGS, flag] });
    expect(mocks.inspectStripe.mock.calls[0][0].env.SETUP_STRIPE).toBe(expected);
  });

  test("refuses invalid Stripe intent before provider calls", async () => {
    vi.stubEnv("SETUP_STRIPE", "invalid");
    await expect(runSetup({ argv: ["--check", ...ARGS] })).rejects.toThrow(/SETUP_STRIPE must be/);
    expect(mocks.runCommand).not.toHaveBeenCalled();
  });

  test("an interactive Stripe choice reaches provisioning even when application keys are skipped", async () => {
    setTerminal(true);
    mocks.promptLine.mockImplementation(async ({ label, defaultValue }) => label.startsWith("Apply this plan") || label.startsWith("Configure Stripe") ? "yes" : defaultValue);
    mocks.promptSecret.mockResolvedValue("");
    await runSetup({ argv: ARGS });
    expect(mocks.applyStripe.mock.calls[0][0].env.SETUP_STRIPE).toBe("true");
    expect(mocks.applyStripe.mock.calls[0][0].env.STRIPE_SECRET_KEY).toBe("");
  });

  test("retains recovered resource secrets but stops before retargeting on a partial resource failure", async () => {
    mocks.applyCloudflare.mockResolvedValue({ ...emptyChanges(), env: { TURNSTILE_SECRET_KEY: PRIVATE_SENTINEL }, manualActions: ["Resolve missing KV permissions."] });
    expect(await runSetup({ argv: ["--yes", ...ARGS] })).toBe(2);
    expect(mocks.upsertEnvVars.mock.calls[0][0].entries).toContainEqual(["TURNSTILE_SECRET_KEY", PRIVATE_SENTINEL]);
    expect(mocks.writeProjectConfig).not.toHaveBeenCalled();
    expect(mocks.applyStripe).not.toHaveBeenCalled();
    expect(mocks.applyIntegrations).not.toHaveBeenCalled();
    expect(output.mock.calls.flat().join("\n")).not.toContain(PRIVATE_SENTINEL);
  });

  test("passes newly prepared billing variables to GitHub and sends Worker secrets only through stdin", async () => {
    mocks.applyStripe.mockResolvedValue({ ...emptyChanges(), env: { STRIPE_SECRET_KEY: PRIVATE_SENTINEL, STRIPE_PRICE_PRO: "price_synthetic" }, wrangler: [{ path: ["vars", "STRIPE_PRICE_PRO"], value: "price_synthetic" }] });
    expect(await runSetup({ argv: ["--yes", ...ARGS] })).toBe(0);
    expect(mocks.applyIntegrations.mock.calls[0][0].env.STRIPE_PRICE_PRO).toBe("price_synthetic");
    const sync = mocks.runCommand.mock.calls.map(([call]) => call).find((call) => call.args?.includes("bulk"));
    expect(JSON.parse(sync.input)).toEqual({ STRIPE_SECRET_KEY: PRIVATE_SENTINEL });
    expect(sync.args.join(" ")).not.toContain(PRIVATE_SENTINEL);
    expect(output.mock.calls.flat().join("\n")).not.toContain(PRIVATE_SENTINEL);
  });

  test("clears a copied project's billing references before provisioning the new project", async () => {
    mocks.readWorkspaceConfig.mockReturnValue({ packageName: "copied-project", constantsContent: CONSTANTS, wrangler: { vars: { STRIPE_PRICE_PRO: "price_copied" }, d1_databases: [{ binding: "D1_DB", database_name: `${TARGET.projectName}-db` }] }, localEnv: { STRIPE_WEBHOOK_SECRET: "whsec_copied" } });
    let inspectedPrice;
    mocks.applyStripe.mockImplementation(async ({ env }) => {
      inspectedPrice = env.STRIPE_PRICE_PRO;
      return { ...emptyChanges(), env: { STRIPE_PRICE_PRO: "price_newProject" } };
    });
    expect(await runSetup({ argv: ["--yes", ...ARGS] })).toBe(0);
    expect(inspectedPrice).toBe("");
    expect(mocks.applyIntegrations.mock.calls[0][0].env.STRIPE_PRICE_PRO).toBe("price_newProject");
    expect(mocks.writeProjectConfig.mock.calls[0][0].updates).toContainEqual({ path: ["vars", "STRIPE_PRICE_PRO"], value: undefined });
  });

  test("checks and persists deployment switches with shell precedence and without secret uploads", async () => {
    vi.stubEnv("FEATURE_BILLING_CHECKOUT_ENABLED", "false");
    vi.stubEnv("FEATURE_GOOGLE_LOGIN_ENABLED", undefined);
    vi.stubEnv("FEATURE_TURNSTILE_ENABLED", undefined);
    const workspace = mocks.readWorkspaceConfig();
    workspace.wrangler.vars.FEATURE_BILLING_CHECKOUT_ENABLED = "true";
    workspace.localEnv = { FEATURE_BILLING_CHECKOUT_ENABLED: "true", FEATURE_GOOGLE_LOGIN_ENABLED: "false", FEATURE_TURNSTILE_ENABLED: "false", GITHUB_TOKEN: PRIVATE_SENTINEL };
    expect(await runSetup({ argv: ["--check", ...ARGS] })).toBe(2);
    expect(output.mock.calls.flat().join("\n")).toContain("Synchronize Wrangler variable FEATURE_BILLING_CHECKOUT_ENABLED");
    expect(mocks.writeProjectConfig).not.toHaveBeenCalled();
    expect(await runSetup({ argv: ["--yes", ...ARGS] })).toBe(0);
    for (const name of ["FEATURE_GOOGLE_LOGIN_ENABLED", "FEATURE_TURNSTILE_ENABLED", "FEATURE_BILLING_CHECKOUT_ENABLED"]) {
      expect(mocks.writeProjectConfig.mock.calls[0][0].updates).toContainEqual({ path: ["vars", name], value: "false" });
      expect(mocks.applyIntegrations.mock.calls[0][0].env[name]).toBe("false");
    }
    expect(mocks.runCommand.mock.calls.some(([call]) => call.args?.includes("bulk"))).toBe(false);
    expect(JSON.stringify(mocks.upsertEnvVars.mock.calls)).not.toContain(PRIVATE_SENTINEL);
    expect(output.mock.calls.flat().join("\n")).not.toContain(PRIVATE_SENTINEL);
  });

  test("refuses malformed deployment switches before any provider inspection", async () => {
    vi.stubEnv("FEATURE_GOOGLE_LOGIN_ENABLED", PRIVATE_SENTINEL);
    await expect(runSetup({ argv: ["--check", ...ARGS] })).rejects.toThrow(/^FEATURE_GOOGLE_LOGIN_ENABLED must be true or false/);
    expect(mocks.runCommand).not.toHaveBeenCalled();
    expect(mocks.inspectCloudflare).not.toHaveBeenCalled();
  });

  test("reports configuration failure without disclosing private child output", async () => {
    mocks.runCommand.mockImplementation(async ({ args }) => ({ code: args.includes("cf-typegen") ? 1 : 0, stdout: "sample-owner", stderr: PRIVATE_SENTINEL }));
    expect(await runSetup({ argv: ["--yes", ...ARGS] })).toBe(2);
    expect(output.mock.calls.flat().join("\n")).toContain("Binding type generation failed");
    expect(output.mock.calls.flat().join("\n")).not.toContain(PRIVATE_SENTINEL);
  });

  test("rejects an OAuth session supplied as a persistent token before provider calls", async () => {
    vi.stubEnv("CLOUDFLARE_API_TOKEN", "synthetic.oauth.jwt");
    await expect(runSetup({ argv: ["--yes", ...ARGS] })).rejects.toThrow(/durable API token/);
    expect(mocks.runCommand).not.toHaveBeenCalled();
    expect(mocks.inspectCloudflare).not.toHaveBeenCalled();
    expect(mocks.upsertEnvVars).not.toHaveBeenCalled();
  });

  test("requires an explicit mode instead of prompting when there is no terminal", async () => {
    setTerminal(false);
    await expect(runSetup({ argv: ARGS })).rejects.toThrow(/Without a terminal/);
    expect(mocks.runCommand).not.toHaveBeenCalled();
    expect(mocks.promptLine).not.toHaveBeenCalled();
  });

  test("allows plan cancellation before saving credentials or making provider changes", async () => {
    setTerminal(true);
    mocks.promptLine.mockImplementation(async ({ defaultValue }) => defaultValue);
    expect(await runSetup({ argv: ARGS })).toBe(0);
    expect(mocks.applyCloudflare).not.toHaveBeenCalled();
    expect(mocks.upsertEnvVars).not.toHaveBeenCalled();
    expect(mocks.writeProjectConfig).not.toHaveBeenCalled();
    expect(mocks.promptSecret).not.toHaveBeenCalled();
  });

  test("reinspects Cloudflare with a newly supplied token before using its credential snapshot", async () => {
    setTerminal(true);
    mocks.inspectIntegrations.mockResolvedValue({ ...emptyChanges(), checkActions: [], github: { secretNames: [] } });
    const refreshed = { accountId: "account-id", zoneId: "zone-id", messages: ["Refreshed target inspection."], manualActions: [], checkActions: [] };
    mocks.inspectCloudflare.mockResolvedValueOnce({ messages: [], manualActions: ["Initial login unavailable."], checkActions: [] }).mockResolvedValueOnce(refreshed);
    mocks.promptLine.mockImplementation(async ({ label, defaultValue }) => label.startsWith("Apply this plan") ? "yes" : defaultValue);
    mocks.promptSecret.mockResolvedValue(PRIVATE_SENTINEL);
    expect(await runSetup({ argv: ARGS })).toBe(0);
    expect(mocks.inspectCloudflare).toHaveBeenCalledTimes(2);
    expect(mocks.applyCloudflare.mock.calls[0][0].inspection).toBe(refreshed);
    expect(mocks.applyCloudflare.mock.calls[0][0].env.CLOUDFLARE_API_TOKEN).toBe(PRIVATE_SENTINEL);
    expect(mocks.applyIntegrations.mock.calls[0][0].env.CLOUDFLARE_ACCOUNT_ID).toBe("account-id");
    expect(mocks.applyIntegrations.mock.calls[0][0].env.CLOUDFLARE_ZONE_ID).toBe("zone-id");
    expect(output.mock.calls.flat().join("\n")).not.toContain(PRIVATE_SENTINEL);
  });

  test("administrator identity is independent of reply-to and check never applies it", async () => {
    mocks.inspectAdministrator.mockResolvedValue({ status: "create", needsPassword: true, messages: [], manualActions: ["Create the initial administrator."] });
    expect(await runSetup({ argv: ["--check", ...ARGS, "--admin-email", "admin@example.com"] })).toBe(2);
    expect(mocks.inspectAdministrator.mock.calls[0][0].email).toBe("admin@example.com");
    expect(mocks.inspectCloudflare.mock.calls[0][0].target.email).toBe(TARGET.email);
    expect(mocks.applyAdministrator).not.toHaveBeenCalled();
    expect(mocks.promptSecret).not.toHaveBeenCalled();
  });

  test("confirms a new administrator password after migrations and keeps it out of saved/provider state", async () => {
    setTerminal(true);
    mocks.inspectAdministrator.mockResolvedValue({ status: "create", needsPassword: true, messages: [], manualActions: [] });
    mocks.promptLine.mockImplementation(async ({ label, defaultValue }) => label.startsWith("Apply this plan") ? "yes" : defaultValue);
    mocks.promptSecret.mockResolvedValue(PRIVATE_SENTINEL);
    expect(await runSetup({ argv: [...ARGS, "--admin-email", "admin@example.com"] })).toBe(0);
    expect(mocks.promptSecret.mock.calls).toEqual([[{ label: "Initial administrator password", trim: false }], [{ label: "Confirm initial administrator password", trim: false }]]);
    expect(mocks.applyAdministrator.mock.calls[0][0].password).toBe(PRIVATE_SENTINEL);
    expect(mocks.applyAdministrator.mock.calls[0][0].email).toBe("admin@example.com");
    expect(JSON.stringify(mocks.upsertEnvVars.mock.calls)).not.toContain(PRIVATE_SENTINEL);
    expect(JSON.stringify(mocks.runCommand.mock.calls)).not.toContain(PRIVATE_SENTINEL);
    expect(output.mock.calls.flat().join("\n")).not.toContain(PRIVATE_SENTINEL);
  });

  test("withholds administrator writes when migrations fail", async () => {
    mocks.runCommand.mockImplementation(async ({ args }) => ({ code: args.includes("migrations") ? 1 : 0, stdout: "sample-owner", stderr: PRIVATE_SENTINEL }));
    expect(await runSetup({ argv: ["--yes", ...ARGS, "--admin-email", "admin@example.com"] })).toBe(2);
    expect(mocks.applyAdministrator).not.toHaveBeenCalled();
    expect(output.mock.calls.flat().join("\n")).toContain("pending successful D1 migrations");
  });

  test("rejects mismatched password confirmation without writing an administrator", async () => {
    const reports = [];
    setTerminal(true);
    mocks.inspectAdministrator.mockResolvedValue({ status: "create", needsPassword: true, messages: [], manualActions: [] });
    mocks.promptLine.mockImplementation(async ({ label, defaultValue }) => label.startsWith("Apply this plan") ? "yes" : defaultValue);
    mocks.promptSecret.mockResolvedValueOnce(PRIVATE_SENTINEL).mockResolvedValueOnce("different-synthetic-password");
    await expect(runSetup({ argv: [...ARGS, "--admin-email", "admin@example.com"], onReport: (report) => reports.push(report) })).rejects.toThrow(/did not match/);
    expect(mocks.applyAdministrator).not.toHaveBeenCalled();
    expect(output.mock.calls.flat().join("\n")).not.toContain(PRIVATE_SENTINEL);
    expect(reports.at(-1).administrator).toMatchObject({ status: "unknown", needsPassword: false });
    expect(reports.at(-1).findings.some((finding) => finding.code === "admin.create")).toBe(false);
  });

  test("keeps noninteractive bootstrap passwords out of provider inputs and local writes", async () => {
    vi.stubEnv("SETUP_ADMIN_PASSWORD", PRIVATE_SENTINEL);
    vi.stubEnv("SETUP_ADMIN_EMAIL", "admin@example.com");
    mocks.inspectAdministrator.mockResolvedValue({ status: "create", needsPassword: true, messages: [], manualActions: [] });
    expect(await runSetup({ argv: ["--yes", ...ARGS] })).toBe(0);
    expect(mocks.applyAdministrator.mock.calls[0][0].password).toBe(PRIVATE_SENTINEL);
    expect(mocks.applyAdministrator.mock.calls[0][0].email).toBe("admin@example.com");
    expect(JSON.stringify(mocks.runCommand.mock.calls)).not.toContain(PRIVATE_SENTINEL);
    expect(JSON.stringify(mocks.applyIntegrations.mock.calls)).not.toContain(PRIVATE_SENTINEL);
    expect(JSON.stringify(mocks.upsertEnvVars.mock.calls)).not.toContain(PRIVATE_SENTINEL);
    expect(mocks.promptSecret).not.toHaveBeenCalled();
  });

  test("publishes localized stable findings and safe administrator metadata without private strings", async () => {
    const reports = [];
    vi.stubEnv("SETUP_ADMIN_PASSWORD", PRIVATE_SENTINEL);
    const diagnostic = vi.spyOn(console, "error").mockImplementation(() => undefined);
    mocks.inspectCloudflare.mockResolvedValue({ accountId: "account-id", zoneId: "zone-id", messages: [], manualActions: [], checkActions: ["Update queues"], findings: [{ id: "queue.metadata:", code: "queue.metadata", kind: "automatic", status: "pending", args: {} }] });
    mocks.inspectAdministrator.mockResolvedValue({ status: "unknown", code: "database-permission", needsPassword: false, userId: PRIVATE_SENTINEL, messages: [], manualActions: ["Check D1 access"] });
    expect(await runSetup({ argv: ["--check", "--language", "zh", ...ARGS], onReport: (report) => reports.push(report) })).toBe(2);
    expect(reports.map((report) => report.status)).toEqual(["running", "incomplete"]);
    expect(reports.at(-1).administrator).toEqual({ status: "unknown", code: "database-permission", needsPassword: false });
    expect(reports.at(-1).findings).toEqual(expect.arrayContaining([expect.objectContaining({ code: "queue.metadata", kind: "automatic" }), expect.objectContaining({ code: "admin.unknown", kind: "manual" })]));
    expect(JSON.stringify(reports)).not.toContain(PRIVATE_SENTINEL);
    expect(output.mock.calls.flat().join("\n")).toContain("并非程序崩溃");
    expect(output.mock.calls.flat().join("\n")).toContain("无需自行编造");
    expect(output.mock.calls.flat().join("\n")).not.toContain("Inspection complete");
    expect(diagnostic).toHaveBeenCalled();
  });

  test("reports actual post-apply administrator outcome and preserves earlier snapshots", async () => {
    const reports = [];
    mocks.inspectAdministrator.mockResolvedValue({ status: "create", code: "create", needsPassword: true, messages: [], manualActions: [] });
    mocks.applyAdministrator.mockResolvedValue({ ...emptyChanges(), manualActions: ["Recover account"], administrator: { status: "unknown", code: "network", needsPassword: false, messages: [], manualActions: ["Recover account"] } });
    expect(await runSetup({ argv: ["--yes", ...ARGS], onReport: (report) => reports.push(report) })).toBe(2);
    expect(reports[0].administrator.status).toBe("create");
    expect(reports.at(-1).administrator).toMatchObject({ status: "unknown", code: "network", needsPassword: false });
    expect(reports.at(-1).findings.some((finding) => finding.code === "admin.create")).toBe(false);
    expect(reports.at(-1).status).toBe("incomplete");
  });

  test("failure after project writes publishes failed outcome without raw provider errors", async () => {
    const reports = [];
    mocks.applyIntegrations.mockRejectedValue(new Error(PRIVATE_SENTINEL));
    await expect(runSetup({ argv: ["--yes", ...ARGS], onReport: (report) => reports.push(report) })).rejects.toThrow(PRIVATE_SENTINEL);
    expect(mocks.writeProjectConfig).toHaveBeenCalled();
    expect(reports.at(-1).status).toBe("failed");
    expect(reports.at(-1).findings).toEqual(expect.arrayContaining([expect.objectContaining({ code: "project.applied", status: "complete" }), expect.objectContaining({ code: "setup.failure" })]));
    expect(JSON.stringify(reports)).not.toContain(PRIVATE_SENTINEL);
  });

  test("invalid language fails before configuration reads or provider calls", async () => {
    const reports = [];
    await expect(runSetup({ argv: ["--language", "fr", "--check"], onReport: (report) => reports.push(report) })).rejects.toThrow("--language");
    expect(mocks.readWorkspaceConfig).not.toHaveBeenCalled();
    expect(mocks.runCommand).not.toHaveBeenCalled();
    expect(reports.at(-1).status).toBe("failed");
  });

});
