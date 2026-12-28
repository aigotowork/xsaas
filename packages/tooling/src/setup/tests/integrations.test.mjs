import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, describe, expect, test, vi } from "vitest";

import { applyIntegrations, inspectIntegrations } from "../integrations.ts";
import { SETUP_COMMAND } from "../config.ts";

const TARGET = { projectName: "sample-app", hostname: "app.example.com", repository: "sample-owner/sample-app", email: "owner@example.com" };
const CI_ENV = { CLOUDFLARE_ACCOUNT_ID: "account-id", CLOUDFLARE_ZONE_ID: "zone-id", NEXT_PUBLIC_SITE_URL: `https://${TARGET.hostname}` };
const GOOGLE_ENV = { GOOGLE_CLIENT_ID: "123456-testclient.apps.googleusercontent.com", GOOGLE_CLIENT_SECRET: "synthetic-google-secret" };
const CI_SECRET = "CLOUDFLARE_API_TOKEN";
const PRIVATE_SENTINEL = "synthetic-private-value-never-for-diagnostics";
const directories = [];

afterEach(async () => {
  for (const directory of directories.splice(0)) {
    await rm(directory, { recursive: true, force: true });
  }
});

function githubRunner({ exists = true, variables = {}, secretNames = [CI_SECRET], repoStatus = 200, resolvedRepository = TARGET.repository, auth = true, failWrite } = {}) {
  const state = { exists, variables: { ...variables }, secretNames: [...secretNames], writesInFlight: 0, peakWrites: 0 };

  function readGithub(args) {
    if (args[0] === "auth") {
      return { code: 0, stdout: JSON.stringify({ hosts: { "github.com": [{ active: true, state: auth ? "success" : "failed", login: "sample-owner" }] } }), stderr: PRIVATE_SENTINEL };
    }
    if (args[0] === "api") {
      if (!state.exists || repoStatus !== 200) {
        const status = state.exists ? repoStatus : 404;
        return { code: 1, stdout: PRIVATE_SENTINEL, stderr: `gh: request failed (HTTP ${status})` };
      }
      return { code: 0, stdout: JSON.stringify({ full_name: resolvedRepository }), stderr: "" };
    }
    if (args[1] === "list") {
      const rows = args[0] === "secret" ? state.secretNames.map((name) => ({ name })) : Object.entries(state.variables).map(([name, value]) => ({ name, value }));
      return { code: 0, stdout: JSON.stringify(rows), stderr: "" };
    }
    return undefined;
  }

  function writeGithub({ args, input }) {
    if (args[0] === "repo" && args[1] === "create") {
      state.exists = true;
    } else if (args[0] === "variable" && args[1] === "set") {
      state.variables[args[2]] = input;
    } else if (args[0] === "secret" && args[1] === "set") {
      state.secretNames.push(args[2]);
    } else {
      throw new Error("Unexpected mutation");
    }
  }

  const run = vi.fn(async ({ command, args, input }) => {
    if (command !== "gh") {
      throw new Error("Unexpected command");
    }
    const result = readGithub(args);
    if (result) {
      return result;
    }
    state.writesInFlight += 1;
    state.peakWrites = Math.max(state.peakWrites, state.writesInFlight);
    await Promise.resolve();
    state.writesInFlight -= 1;
    if (failWrite === args[0]) {
      return { code: 1, stdout: PRIVATE_SENTINEL, stderr: PRIVATE_SENTINEL };
    }
    writeGithub({ args, input });
    return { code: 0, stdout: PRIVATE_SENTINEL, stderr: "" };
  });
  return { run, state };
}

function googleFetch({ body = "Sign in", url = "https://accounts.google.com/v3/signin/identifier", ok = true } = {}) {
  return vi.fn(async () => ({ ok, url, text: async () => body }));
}

function safeOutput(changes) {
  return JSON.stringify({ messages: changes.messages, manualActions: changes.manualActions, checkActions: changes.checkActions });
}

async function clientFile(contents) {
  const directory = await mkdtemp(join(tmpdir(), "setup-google-"));
  directories.push(directory);
  const path = join(directory, "client.json");
  await writeFile(path, typeof contents === "string" ? contents : JSON.stringify(contents), { mode: 0o600 });
  return path;
}

describe("GitHub setup discovery and apply", () => {
  test("inspection reads the explicit repo and Actions secret names without mutating or leaking output", async () => {
    const { run } = githubRunner();
    const inspection = await inspectIntegrations({ target: TARGET, env: CI_ENV, run });

    expect(inspection.github).toMatchObject({ login: "sample-owner", repository: TARGET.repository, status: "ready", secretNames: [CI_SECRET] });
    expect(run.mock.calls.some(([call]) => call.args[1] === "set" || call.args[1] === "create")).toBe(false);
    expect(run.mock.calls.find(([call]) => call.args[0] === "api")[0].args).toContain(`repos/${TARGET.repository}`);
    expect(run.mock.calls.find(([call]) => call.args[0] === "secret")[0].args).toEqual(["secret", "list", "--app", "actions", "--repo", TARGET.repository, "--json", "name"]);
    expect(run.mock.calls.flatMap(([call]) => call.args)).not.toContain("--show-token");
    expect(run.mock.calls.every(([call]) => call.env.GH_HOST === "github.com")).toBe(true);
    expect(safeOutput(inspection)).not.toContain(PRIVATE_SENTINEL);
  });

  test("creates a missing private repository only during apply and reuses it on the next run", async () => {
    const { run, state } = githubRunner({ exists: false, secretNames: [] });
    const env = { ...CI_ENV, CLOUDFLARE_API_TOKEN: PRIVATE_SENTINEL, NEXT_PUBLIC_EXTRA: "public", STRIPE_PRICE_CUSTOM: "price_custom", STRIPE_SECRET_KEY: "synthetic-stripe-key", CLOUDFLARE_S3_ACCESS_KEY: PRIVATE_SENTINEL, CLOUDFLARE_S3_SECRET_KEY: PRIVATE_SENTINEL, CLOUDFLARE_S3_ENDPOINT: "https://storage.example.com" };
    const inspection = await inspectIntegrations({ target: TARGET, env, run });
    expect(inspection.github.status).toBe("missing");
    expect(inspection.checkActions.join(" ")).toContain("Create the selected private GitHub repository");
    expect(state.exists).toBe(false);
    run.mockClear();

    const changes = await applyIntegrations({ target: TARGET, env, run, inspection });
    expect(run.mock.calls[0][0].args).toEqual(["repo", "create", TARGET.repository, "--private"]);
    expect(state.peakWrites).toBe(1);
    expect(state.variables).toEqual({ ...CI_ENV, STRIPE_PRICE_CUSTOM: "price_custom" });
    const secretWrite = run.mock.calls.find(([call]) => call.args[0] === "secret")[0];
    expect(secretWrite.args).not.toContain(PRIVATE_SENTINEL);
    expect(secretWrite.args).not.toContain("--body");
    expect(secretWrite.input).toBe(PRIVATE_SENTINEL);
    expect(changes.manualActions).toEqual([]);
    expect(safeOutput(changes)).not.toContain(PRIVATE_SENTINEL);

    const next = await inspectIntegrations({ target: TARGET, env, run });
    expect(next.checkActions).toEqual([]);
    run.mockClear();
    await applyIntegrations({ target: TARGET, env, run, inspection: next });
    expect(run).not.toHaveBeenCalled();
  });

  test("preserves an existing CI secret even when a new token is supplied", async () => {
    const { run } = githubRunner({ variables: CI_ENV });
    const env = { ...CI_ENV, CLOUDFLARE_API_TOKEN: PRIVATE_SENTINEL };
    const inspection = await inspectIntegrations({ target: TARGET, env, run });
    expect(inspection.checkActions).toEqual([]);
    run.mockClear();
    const changes = await applyIntegrations({ target: TARGET, env, run, inspection });
    expect(run).not.toHaveBeenCalled();
    expect(changes.manualActions).toEqual([]);
  });

  test("reports fixable check work separately from unresolved apply prerequisites without values", async () => {
    const { run } = githubRunner({ variables: { ...CI_ENV, NEXT_PUBLIC_SITE_URL: PRIVATE_SENTINEL }, secretNames: [] });
    const env = { ...CI_ENV, NEXT_PUBLIC_EXTRA: "public-extra", CLOUDFLARE_API_TOKEN: PRIVATE_SENTINEL };
    const inspection = await inspectIntegrations({ target: TARGET, env, run });
    expect(inspection.manualActions).toEqual([]);
    expect(inspection.checkActions).toEqual([
      "Synchronize GitHub variable NEXT_PUBLIC_SITE_URL by applying setup.",
      `CLOUDFLARE_API_TOKEN is supplied locally, but the GitHub Actions secret is missing. Run ${SETUP_COMMAND} and confirm the plan to copy it securely; --check never synchronizes secrets.`,
    ]);
    expect(safeOutput(inspection)).not.toContain(PRIVATE_SENTINEL);
    expect(safeOutput(inspection)).not.toContain("public-extra");
    const changes = await applyIntegrations({ target: TARGET, env, run, inspection });
    expect(changes.manualActions).toEqual([]);
    expect(changes).not.toHaveProperty("checkActions");
  });

  test("does not substitute Wrangler OAuth for a missing persistent CI token", async () => {
    const { run } = githubRunner({ secretNames: [], variables: CI_ENV });
    const env = { ...CI_ENV, WRANGLER_OAUTH_TOKEN: PRIVATE_SENTINEL };
    const inspection = await inspectIntegrations({ target: TARGET, env, run });
    run.mockClear();
    const changes = await applyIntegrations({ target: TARGET, env, run, inspection });
    expect(run).not.toHaveBeenCalled();
    expect(changes.manualActions.join(" ")).toContain("https://dash.cloudflare.com/profile/api-tokens");
    expect(safeOutput(changes)).not.toContain(PRIVATE_SENTINEL);
  });

  test("takes account/zone and price values from the composed apply environment", async () => {
    const { run, state } = githubRunner();
    const inspection = await inspectIntegrations({ target: TARGET, env: {}, run });
    expect(inspection.manualActions.join(" ")).toContain("CLOUDFLARE_ACCOUNT_ID");
    const env = { ...CI_ENV, NEXT_PUBLIC_SITE_URL: "https://old.example.com", STRIPE_PRICE_ADDON_SEATS_YEAR: "price_year" };
    const changes = await applyIntegrations({ target: TARGET, env, run, inspection });
    expect(state.variables).toMatchObject({ ...CI_ENV, STRIPE_PRICE_ADDON_SEATS_YEAR: "price_year" });
    expect(changes.manualActions).toEqual([]);
  });

  test("synchronizes declared feature switches and ignores undeclared public prefixes", async () => {
    const { run, state } = githubRunner({ variables: CI_ENV });
    const env = { ...CI_ENV, FEATURE_GOOGLE_LOGIN_ENABLED: "false", FEATURE_TURNSTILE_ENABLED: "true", FEATURE_BILLING_CHECKOUT_ENABLED: "false", NEXT_PUBLIC_UNDECLARED: PRIVATE_SENTINEL, GITHUB_TOKEN: PRIVATE_SENTINEL };
    const inspection = await inspectIntegrations({ target: TARGET, env, run });
    expect(inspection.checkActions).toHaveLength(3);
    await applyIntegrations({ target: TARGET, env, run, inspection });
    expect(state.variables).toEqual({ ...CI_ENV, FEATURE_GOOGLE_LOGIN_ENABLED: "false", FEATURE_TURNSTILE_ENABLED: "true", FEATURE_BILLING_CHECKOUT_ENABLED: "false" });
    expect(safeOutput(inspection)).not.toContain(PRIVATE_SENTINEL);
  });

  test.each([401, 403, 500])("does not treat HTTP %s as a missing repository", async (repoStatus) => {
    const { run } = githubRunner({ repoStatus });
    const inspection = await inspectIntegrations({ target: TARGET, env: CI_ENV, run });
    expect(inspection.github.status).toBe("unavailable");
    run.mockClear();
    const changes = await applyIntegrations({ target: TARGET, env: CI_ENV, run, inspection });
    expect(run).not.toHaveBeenCalled();
    expect(changes.manualActions.join(" ")).toContain("repository discovery failed");
  });

  test("checks JSON auth state even when gh auth status exits zero", async () => {
    const { run } = githubRunner({ auth: false });
    const inspection = await inspectIntegrations({ target: TARGET, env: CI_ENV, run });
    expect(inspection.github.status).toBe("unavailable");
    expect(run).toHaveBeenCalledTimes(1);
    expect(inspection.manualActions.join(" ")).toContain("gh auth login");
    expect(safeOutput(inspection)).not.toContain(PRIVATE_SENTINEL);
  });

  test("reuses the caller's discovered GitHub login without another account read", async () => {
    const { run } = githubRunner();
    const inspection = await inspectIntegrations({ target: TARGET, env: CI_ENV, run, githubLogin: "sample-owner" });
    expect(inspection.github.login).toBe("sample-owner");
    expect(run.mock.calls.some(([call]) => call.args[0] === "auth")).toBe(false);
    expect(run.mock.calls.filter(([call]) => call.args[0] === "api")).toHaveLength(1);
  });

  test("allows an explicitly selected organization repository", async () => {
    const target = { ...TARGET, repository: "sample-organization/sample-app" };
    const { run } = githubRunner({ resolvedRepository: target.repository });
    const inspection = await inspectIntegrations({ target, env: CI_ENV, run, githubLogin: "sample-owner" });
    expect(inspection.github.status).toBe("ready");
    expect(inspection.github.repository).toBe(target.repository);
  });

  test.each(["variable", "secret"])("refuses apply when the %s list is unavailable or malformed", async (kind) => {
    const fixture = githubRunner();
    const run = vi.fn(async (input) => input.args[0] === kind && input.args[1] === "list"
      ? { code: 1, stdout: PRIVATE_SENTINEL, stderr: PRIVATE_SENTINEL }
      : fixture.run(input));
    const inspection = await inspectIntegrations({ target: TARGET, env: CI_ENV, run });
    expect(inspection.github.status).toBe("unavailable");
    run.mockClear();
    const changes = await applyIntegrations({ target: TARGET, env: CI_ENV, run, inspection });
    expect(run).not.toHaveBeenCalled();
    expect(safeOutput(changes)).not.toContain(PRIVATE_SENTINEL);
  });

  test("refuses apply to an archived repository", async () => {
    const fixture = githubRunner();
    const run = vi.fn(async (input) => input.args[0] === "api"
      ? { code: 0, stdout: JSON.stringify({ full_name: TARGET.repository, archived: true }), stderr: "" }
      : fixture.run(input));
    const inspection = await inspectIntegrations({ target: TARGET, env: CI_ENV, run });
    expect(inspection.github.status).toBe("unavailable");
    expect(inspection.manualActions.join(" ")).toContain("archived or disabled");
  });

  test("refuses a repository redirected to a different owner", async () => {
    const { run } = githubRunner({ resolvedRepository: "unexpected-owner/sample-app" });
    await expect(inspectIntegrations({ target: TARGET, env: CI_ENV, run })).rejects.toThrow("different owner or repository");
  });

  test.each(["--malicious", "https://github.com/owner/repo", "owner/repo/extra", "owner/.", "owner/.."])("rejects ambiguous repository input %s before discovery", async (repository) => {
    const { run } = githubRunner();
    await expect(inspectIntegrations({ target: { ...TARGET, repository }, env: CI_ENV, run })).rejects.toThrow("OWNER/REPO");
    expect(run).not.toHaveBeenCalled();
  });

  test.each([{ repository: "other-owner/other-repo" }, { hostname: "other.example.com" }])("rejects a changed apply target %j", async (override) => {
    const { run } = githubRunner();
    const inspection = await inspectIntegrations({ target: TARGET, env: CI_ENV, run });
    run.mockClear();
    await expect(applyIntegrations({ target: { ...TARGET, ...override }, env: CI_ENV, run, inspection })).rejects.toThrow("changed after inspection");
    expect(run).not.toHaveBeenCalled();
  });

  test.each(["repo", "variable", "secret"])("redacts %s mutation failures and stops subsequent writes", async (failWrite) => {
    const { run, state } = githubRunner({ exists: failWrite !== "repo", secretNames: [], failWrite });
    const env = { ...CI_ENV, CLOUDFLARE_API_TOKEN: PRIVATE_SENTINEL };
    const inspection = await inspectIntegrations({ target: TARGET, env, run });
    let error;
    try {
      await applyIntegrations({ target: TARGET, env, run, inspection });
    } catch (caught) {
      error = caught;
    }
    expect(error).toBeInstanceOf(Error);
    expect(String(error)).not.toContain(PRIVATE_SENTINEL);
    expect(error.cause).toBeUndefined();
    expect(state.secretNames).toEqual([]);
  });

  test("redacts thrown process errors rather than retaining their credential-bearing cause", async () => {
    const { run } = githubRunner();
    run.mockRejectedValue(new Error(PRIVATE_SENTINEL));
    const inspection = await inspectIntegrations({ target: TARGET, env: CI_ENV, run });
    expect(inspection.github.status).toBe("unavailable");
    expect(safeOutput(inspection)).not.toContain(PRIVATE_SENTINEL);
  });
});

describe("Google setup credentials and live callback decisions", () => {
  test("returns only the public ID as a Wrangler variable and probes the exact native callback", async () => {
    const { run } = githubRunner();
    const fetchImpl = googleFetch();
    const inspection = await inspectIntegrations({ target: TARGET, env: GOOGLE_ENV, run, fetchImpl });
    expect(inspection.env).toEqual(GOOGLE_ENV);
    expect(inspection.wrangler).toEqual([{ path: ["vars", "GOOGLE_CLIENT_ID"], value: GOOGLE_ENV.GOOGLE_CLIENT_ID }]);
    expect(inspection.google.status).toBe("accepted");
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url.searchParams.get("redirect_uri")).toBe(`https://${TARGET.hostname}/api/auth/callback/google`);
    expect(url.searchParams.get("code_challenge_method")).toBe("S256");
    expect(url.toString()).not.toContain(GOOGLE_ENV.GOOGLE_CLIENT_SECRET);
    expect(init.credentials).toBe("omit");
    expect(safeOutput(inspection)).not.toContain(GOOGLE_ENV.GOOGLE_CLIENT_SECRET);
  });

  test("explicit web-client file overrides env and stale downloaded redirects do not block a live accepted callback", async () => {
    const contents = { web: { client_id: GOOGLE_ENV.GOOGLE_CLIENT_ID, client_secret: GOOGLE_ENV.GOOGLE_CLIENT_SECRET, project_id: "sample-google-project", redirect_uris: ["https://old.example.com/old-callback"] } };
    const path = await clientFile(contents);
    const { run } = githubRunner();
    const inspection = await inspectIntegrations({ target: TARGET, env: { GOOGLE_CLIENT_ID: "old" }, run, googleClientFile: path, fetchImpl: googleFetch() });
    expect(inspection.env).toEqual(GOOGLE_ENV);
    expect(inspection.google.status).toBe("accepted");
    expect(inspection.google.manualActions).toEqual([]);
    expect(JSON.parse(await readFile(path, "utf8"))).toEqual(contents);
  });

  test.each(["redirect_uri_mismatch", "invalid_client", "deleted_client"])("treats HTTP-200 Google %s error UI as rejection with exact manual values", async (code) => {
    const { run } = githubRunner();
    const fetchImpl = googleFetch({ body: `${code} ${PRIVATE_SENTINEL}`, url: "https://accounts.google.com/signin/oauth/error" });
    const inspection = await inspectIntegrations({ target: TARGET, env: GOOGLE_ENV, run, fetchImpl });
    expect(inspection.google.status).toBe("rejected");
    const manual = inspection.google.manualActions.join(" ");
    expect(manual).toContain(`https://console.cloud.google.com/auth/clients/${GOOGLE_ENV.GOOGLE_CLIENT_ID}?project=123456`);
    expect(manual).toContain(`origin https://${TARGET.hostname}`);
    expect(manual).toContain(`URI https://${TARGET.hostname}/api/auth/callback/google`);
    expect(manual).toContain("preserve existing entries");
    expect(safeOutput(inspection)).not.toContain(PRIVATE_SENTINEL);
    expect(safeOutput(inspection)).not.toContain(GOOGLE_ENV.GOOGLE_CLIENT_SECRET);
  });

  test("uses the selected file's project in the manual Console link", async () => {
    const path = await clientFile({ web: { client_id: GOOGLE_ENV.GOOGLE_CLIENT_ID, client_secret: GOOGLE_ENV.GOOGLE_CLIENT_SECRET, project_id: "sample-google-project" } });
    const { run } = githubRunner();
    const inspection = await inspectIntegrations({ target: TARGET, env: {}, run, googleClientFile: path, fetchImpl: googleFetch({ body: "invalid_client" }) });
    expect(inspection.google.manualActions.join(" ")).toContain("project=sample-google-project");
  });

  test("network failure is unverified, with safe instructions and usable local credentials", async () => {
    const { run } = githubRunner();
    const fetchImpl = vi.fn(async () => { throw new Error(PRIVATE_SENTINEL); });
    const inspection = await inspectIntegrations({ target: TARGET, env: GOOGLE_ENV, run, fetchImpl });
    expect(inspection.google.status).toBe("unverified");
    expect(inspection.findings).toContainEqual(expect.objectContaining({ code: "google.network", kind: "manual", status: "pending" }));
    expect(JSON.stringify(inspection.findings)).not.toContain(PRIVATE_SENTINEL);
    expect(inspection.env).toEqual(GOOGLE_ENV);
    expect(inspection.google.manualActions.join(" ")).toContain("could not be verified");
    expect(inspection.google.manualActions.join(" ")).toContain("network/proxy access");
    expect(inspection.google.manualActions.join(" ")).not.toContain("console.cloud.google.com");
    expect(inspection.google.manualActions.join(" ")).not.toContain("Save");
    expect(safeOutput(inspection)).not.toContain(PRIVATE_SENTINEL);
  });

  test("an unknown response does not establish callback acceptance", async () => {
    const { run } = githubRunner();
    const inspection = await inspectIntegrations({ target: TARGET, env: GOOGLE_ENV, run, fetchImpl: googleFetch({ url: "https://example.com/signin/identifier" }) });
    expect(inspection.google.status).toBe("unverified");
  });

  test("leaves absent optional Google credentials disabled and reports incomplete credentials", async () => {
    const { run } = githubRunner();
    const fetchImpl = googleFetch();
    const absent = await inspectIntegrations({ target: TARGET, env: {}, run, fetchImpl });
    const partial = await inspectIntegrations({ target: TARGET, env: { GOOGLE_CLIENT_ID: GOOGLE_ENV.GOOGLE_CLIENT_ID }, run, fetchImpl });
    expect(absent.google.status).toBe("disabled");
    expect(absent.google.manualActions).toEqual([]);
    expect(partial.google.manualActions.join(" ")).toContain("provide both");
    expect(partial.env).toEqual({});
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  test.each(["not JSON", { installed: { client_id: PRIVATE_SENTINEL } }, { web: { client_id: GOOGLE_ENV.GOOGLE_CLIENT_ID } }])("rejects a selected file without a complete web client", async (contents) => {
    const path = await clientFile(contents);
    const { run } = githubRunner();
    await expect(inspectIntegrations({ target: TARGET, env: GOOGLE_ENV, run, googleClientFile: path, fetchImpl: googleFetch() })).rejects.toThrow("web OAuth");
  });

  test("rejects oversized credential files before parsing or probing", async () => {
    const path = await clientFile(" ".repeat(64 * 1024 + 1));
    const { run } = githubRunner();
    const fetchImpl = googleFetch();
    await expect(inspectIntegrations({ target: TARGET, env: {}, run, googleClientFile: path, fetchImpl })).rejects.toThrow("64 KiB");
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  test("reports a missing explicitly selected file instead of silently falling back to env", async () => {
    const path = await clientFile({});
    await rm(path);
    const { run } = githubRunner();
    await expect(inspectIntegrations({ target: TARGET, env: GOOGLE_ENV, run, googleClientFile: path, fetchImpl: googleFetch() })).rejects.toThrow("could not be opened");
  });

  test.each([
    { ...GOOGLE_ENV, GOOGLE_CLIENT_SECRET: `${PRIVATE_SENTINEL}\nINJECTED=value` },
    { ...GOOGLE_ENV, GOOGLE_CLIENT_ID: PRIVATE_SENTINEL },
  ])("rejects invalid env credential syntax without echoing it", async (env) => {
    const { run } = githubRunner();
    const fetchImpl = googleFetch();
    let error;
    try {
      await inspectIntegrations({ target: TARGET, env, run, fetchImpl });
    } catch (caught) {
      error = caught;
    }
    expect(error).toBeInstanceOf(Error);
    expect(String(error)).not.toContain(PRIVATE_SENTINEL);
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
