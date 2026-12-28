import { spawnSync } from "node:child_process";
import { applicationEnvironment } from "../../application/launcher.mjs";
import { resolveApplicationContext } from "../../application/context.mjs";

import { describe, expect, test, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { ROLES_ENUM } from "@xsaas/saas-server/modules/identity/policy/roles.ts";
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "@xsaas/saas-server/modules/identity/policy/password.ts";
import { verifyPassword } from "@xsaas/saas-server/runtime/utils/password-hasher.ts";
import { decideAdministrator } from "../admin-model.ts";
import { applyAdministrator as applyNativeAdministrator, inspectAdministrator as inspectNativeAdministrator } from "../admin.ts";

const EMAIL = "operator@example.com";
const PASSWORD = "synthetic operator password";
const NATIVE_IMPORT_TIMEOUT_MS = 15_000;
const ENVIRONMENT = {
  GOOGLE_CLIENT_ID: "synthetic-google", GOOGLE_CLIENT_SECRET: "synthetic-private",
  GITHUB_CLIENT_ID: "synthetic-github", GITHUB_CLIENT_SECRET: "synthetic-private",
  OIDC_PROVIDER_ID: "company", OIDC_PROVIDER_NAME: "Company", OIDC_ISSUER_URL: "https://identity.example.com",
  OIDC_CLIENT_ID: "synthetic-client", OIDC_CLIENT_SECRET: "synthetic-private",
};
const EMPTY = state();
const READY = state({ hasAdministrator: 1, hasUsableAdministrator: 1, targets: [{ id: "selected-user", role: ROLES_ENUM.ADMIN, eligible: 1 }] });
const PREVIEW = { status: "create", code: "create", email: EMAIL, needsPassword: true, messages: [], manualActions: [] };

function inspectAdministrator(input) {
  return inspectNativeAdministrator({ environment: ENVIRONMENT, ...input });
}

function applyAdministrator(input) {
  return applyNativeAdministrator({ environment: ENVIRONMENT, ...input });
}

function state({ hasAdministrator = 0, hasUsableAdministrator = 0, targets = [] } = {}) {
  return [{ results: [{ hasAdministrator, hasUsableAdministrator }] }, { results: targets }];
}

function mutationResult(applied = 1) {
  return [{ results: [] }, { results: [{ applied }] }];
}

describe("administrator decisions", () => {
  test.each([
    { name: "fresh operator", email: EMAIL, status: "create", password: true },
    { name: "missing identity", status: "blocked" },
    { name: "eligible ordinary user", email: EMAIL, targets: [{ id: "ordinary", role: ROLES_ENUM.USER, eligible: 1 }], status: "promote" },
    { name: "ineligible ordinary user", email: EMAIL, targets: [{ id: "ordinary", role: ROLES_ENUM.USER, eligible: 0 }], status: "blocked" },
    { name: "unexpected role", email: EMAIL, targets: [{ id: "ordinary", role: "unknown", eligible: 1 }], status: "blocked" },
    { name: "ambiguous identity", email: EMAIL, targets: [{ id: "one", role: ROLES_ENUM.USER, eligible: 1 }, { id: "two", role: ROLES_ENUM.USER, eligible: 1 }], status: "blocked" },
    { name: "existing administrator", hasAdministrator: true, hasUsableAdministrator: true, status: "ready" },
    { name: "selected existing administrator", email: EMAIL, hasAdministrator: true, hasUsableAdministrator: true, targets: [{ id: "selected", role: ROLES_ENUM.ADMIN, eligible: 1 }], status: "ready" },
    { name: "another operator while an administrator exists", email: EMAIL, hasAdministrator: true, hasUsableAdministrator: true, status: "blocked" },
    { name: "ordinary target while an administrator exists", email: EMAIL, hasAdministrator: true, hasUsableAdministrator: true, targets: [{ id: "ordinary", role: ROLES_ENUM.USER, eligible: 1 }], status: "blocked" },
    { name: "unusable existing administrator", hasAdministrator: true, hasUsableAdministrator: false, status: "blocked" },
  ])("selects $status for $name", ({ status, password = false, ...input }) => {
    const result = decideAdministrator({ hasAdministrator: false, hasUsableAdministrator: false, targets: [], ...input });
    expect(result.status).toBe(status);
    expect(result.needsPassword).toBe(password);
    expect(result.manualActions.length > 0).toBe(status === "blocked");
    if (status === "promote") {
      expect(result.messages.join(" ")).toMatch(/sign out and sign in again/i);
    }
  });
});

describe("administrator inspection transport", () => {
  test("normalizes identity and performs one bounded read batch without exposing credential fields", async () => {
    const query = vi.fn(async () => EMPTY);
    const result = await inspectAdministrator({ email: " Operator@Example.COM ", query });
    expect(result.email).toBe(EMAIL);
    expect(result.needsPassword).toBe(true);
    expect(query).toHaveBeenCalledTimes(1);
    const queries = query.mock.calls[0][0];
    expect(queries).toHaveLength(2);
    expect(queries.every(({ sql }) => sql.startsWith("select "))).toBe(true);
    expect(queries[1].sql).toContain("limit ?");
    expect(queries[1].params).toContain(2);
    expect(queries[1].params).toContain(EMAIL);
    expect(queries[0].sql).toContain("passkey_credential");
    expect(JSON.stringify(result)).not.toContain("passwordHash");
  });

  test.each(["not-an-email", `a${"x".repeat(255)}@example.com`, "operator@example.com\nprivate-value"])(
    "refuses invalid identity without querying or echoing input", async (email) => {
      const query = vi.fn();
      const result = await inspectAdministrator({ email, query });
      expect(result.status).toBe("blocked");
      expect(result.needsPassword).toBe(false);
      expect(query).not.toHaveBeenCalled();
      expect(result.email).toBeUndefined();
    },
  );

  test.each(["", "   "])("treats a blank identity as unset for existing administrator discovery", async (email) => {
    const query = vi.fn(async () => READY);
    const result = await inspectAdministrator({ email, query });
    expect(result.status).toBe("ready");
    expect(result.email).toBeUndefined();
    expect(query).toHaveBeenCalledTimes(1);
  });

  test("withholds provider errors and malformed result data", async () => {
    const privateValue = "synthetic private provider detail";
    for (const query of [vi.fn(async () => { throw new Error(privateValue); }), vi.fn(async () => [{ results: [{ privateValue }] }])]) {
      const result = await inspectAdministrator({ email: EMAIL, query });
      expect(result.status).toBe("unknown");
      expect(result.needsPassword).toBe(false);
      expect(result.manualActions.join(" ")).toContain("Administrator inspection");
      expect(JSON.stringify(result)).not.toContain(privateValue);
    }
  });

  test.each([
    [Object.assign(new Error("provider private value"), { status: 403, codes: [10000] }), "database-permission"],
    [Object.assign(new Error("provider private value"), { status: 404 }), "database-unavailable"],
    [new Error("no such table: private_auth_table"), "schema-missing"],
    [new Error("no such column: private_auth_column"), "schema-missing"],
    [new Error("invalid query batch: private SQL"), "query-transport"],
    [new Error("fetch failed: private proxy"), "network"],
    [new DOMException("private timeout", "TimeoutError"), "network"],
    [Object.assign(new Error("private gateway"), { status: 502 }), "network"],
    [new Error("private unknown details"), "inspection-failed"],
  ])("reports safe %s classification as %s and never treats failure as creation", async (error, code) => {
    const query = vi.fn().mockRejectedValue(error);
    const result = await inspectAdministrator({ email: EMAIL, query });
    expect(result).toMatchObject({ status: "unknown", code, needsPassword: false });
    expect(JSON.stringify(result)).not.toContain(error.message);
    const change = await applyAdministrator({ inspection: PREVIEW, password: PASSWORD, query });
    expect(change.administrator).toMatchObject({ status: "unknown", code, needsPassword: false });
    expect(query).toHaveBeenCalledTimes(2);
    expect(query.mock.calls.every(([queries]) => queries.every(({ sql }) => sql.startsWith("select ")))).toBe(true);
  });

  test.each([undefined, null, {}, [], [{ results: [] }, { results: [] }], [{ results: [{ hasAdministrator: 2, hasUsableAdministrator: 0 }] }, { results: [] }]])(
    "rejects a malformed result without inferring an empty database", async (raw) => {
      const result = await inspectAdministrator({ email: EMAIL, query: async () => raw });
      expect(result).toMatchObject({ status: "unknown", code: "result-shape", needsPassword: false });
    },
  );

  test("uses canonical configured Google, GitHub and OIDC IDs and excludes disabled channels", async () => {
    const query = vi.fn(async () => EMPTY);
    await inspectAdministrator({ email: EMAIL, query });
    for (const provider of ["google", "github", ENVIRONMENT.OIDC_PROVIDER_ID]) {
      expect(query.mock.calls[0][0][0].params).toContain(provider);
    }
    query.mockClear();
    await inspectAdministrator({ email: EMAIL, query, environment: { ...ENVIRONMENT, FEATURE_GOOGLE_LOGIN_ENABLED: "false", FEATURE_GITHUB_LOGIN_ENABLED: "false", FEATURE_OIDC_LOGIN_ENABLED: "false" } });
    for (const provider of ["google", "github", ENVIRONMENT.OIDC_PROVIDER_ID]) {
      expect(query.mock.calls[0][0][0].params).not.toContain(provider);
    }
  });
});

describe("administrator application transport", () => {
  test("creates using generated schema defaults and the application hasher in one atomic guarded batch", async () => {
    const query = vi.fn().mockResolvedValueOnce(EMPTY).mockResolvedValueOnce(mutationResult()).mockResolvedValueOnce(READY);
    const result = await applyAdministrator({ inspection: PREVIEW, password: PASSWORD, query });
    expect(result.manualActions).toEqual([]);
    expect(result.env).toEqual({});
    expect(result.wrangler).toEqual([]);
    const [mutation, receipt, account] = query.mock.calls[1][0];
    expect(mutation.sql).toMatch(/^insert into/);
    expect(mutation.sql).toContain("where not exists");
    expect(mutation.sql).toContain("lower(");
    expect(receipt.sql).toContain("changes()");
    expect(mutation.params.some((value) => typeof value === "string" && /^usr_[\w-]{24}$/.test(value))).toBe(true);
    expect(account.sql).toContain('insert into "auth_account"');
    expect(account.sql).toContain("where changes() = 1");
    expect(account.params).toContain("credential");
    expect(mutation.sql).not.toContain("passwordHash");
    const storedHash = account.params.find((value) => typeof value === "string" && value.startsWith("pbkdf2-"));
    expect((await verifyPassword({ storedHash, passwordAttempt: PASSWORD })).isValid).toBe(true);
    expect(mutation.params).not.toContain(PASSWORD);
    expect(account.params).not.toContain(PASSWORD);
    expect(JSON.stringify(result)).not.toContain(PASSWORD);
    expect(JSON.stringify(result)).not.toContain(storedHash);
  });

  test.each([undefined, "a".repeat(PASSWORD_MIN_LENGTH - 1), "a".repeat(PASSWORD_MAX_LENGTH + 1)])(
    "rejects a missing or out-of-policy new password before writing", async (password) => {
      const query = vi.fn(async () => EMPTY);
      const result = await applyAdministrator({ inspection: PREVIEW, password, query });
      expect(query).toHaveBeenCalledTimes(1);
      expect(result.manualActions.join(" ")).toContain(`${PASSWORD_MIN_LENGTH}–${PASSWORD_MAX_LENGTH}`);
    },
  );

  test("promotes an existing eligible identity without writing credentials or verification", async () => {
    const query = vi.fn()
      .mockResolvedValueOnce(state({ targets: [{ id: "selected-user", role: ROLES_ENUM.USER, eligible: 1 }] }))
      .mockResolvedValueOnce(mutationResult())
      .mockResolvedValueOnce(READY);
    const result = await applyAdministrator({ inspection: PREVIEW, password: "irrelevant", query });
    const mutation = query.mock.calls[1][0][0];
    expect(mutation.sql).toMatch(/^update/);
    const setClause = mutation.sql.split(" where ")[0];
    expect(setClause).toContain('"role" = ?');
    expect(setClause).not.toContain("passwordHash");
    expect(setClause).not.toContain("emailVerified");
    expect(mutation.params).not.toContain("irrelevant");
    expect(result.messages.join(" ")).toMatch(/sign out and sign in again/i);
  });

  test("refreshes a stale preview and ignores supplied password when administrator already exists", async () => {
    const query = vi.fn(async () => READY);
    const result = await applyAdministrator({ inspection: PREVIEW, password: "a".repeat(PASSWORD_MAX_LENGTH + 1), query });
    expect(query).toHaveBeenCalledTimes(1);
    expect(result.manualActions).toEqual([]);
  });

  test("a losing same-identity attempt does not claim that its supplied password was installed", async () => {
    const query = vi.fn().mockResolvedValueOnce(EMPTY).mockResolvedValueOnce(mutationResult(0)).mockResolvedValueOnce(READY);
    const result = await applyAdministrator({ inspection: PREVIEW, password: PASSWORD, query });
    expect(result.messages.join(" ")).toContain("Another setup attempt");
    expect(result.messages.join(" ")).not.toContain("supplied password");
  });

  test("requires verified access after the guarded write", async () => {
    const query = vi.fn().mockResolvedValueOnce(EMPTY).mockResolvedValueOnce(mutationResult(0)).mockResolvedValueOnce(EMPTY);
    const result = await applyAdministrator({ inspection: PREVIEW, password: PASSWORD, query });
    expect(result.manualActions.length).toBeGreaterThan(0);
    expect(result.messages.join(" ")).toContain("did not establish access");
  });

  test("preserves unknown outcome when post-write inspection fails", async () => {
    const query = vi.fn().mockResolvedValueOnce(EMPTY).mockResolvedValueOnce(mutationResult()).mockRejectedValueOnce(new Error("fetch failed: private proxy"));
    const result = await applyAdministrator({ inspection: PREVIEW, password: PASSWORD, query });
    expect(result.administrator).toMatchObject({ status: "unknown", code: "network", needsPassword: false });
    expect(result.messages.join(" ")).toContain("may already have completed");
    expect(JSON.stringify(result)).not.toContain(PASSWORD);
    expect(JSON.stringify(result)).not.toContain("private proxy");
  });

  test("withholds password/hash/provider details after a write failure", async () => {
    const privateValue = "synthetic password/hash/provider details";
    const query = vi.fn().mockResolvedValueOnce(EMPTY).mockRejectedValueOnce(new Error(privateValue));
    try {
      await applyAdministrator({ inspection: PREVIEW, password: PASSWORD, query });
      expect.unreachable("Expected safe failure");
    } catch (error) {
      expect(error.message).toContain("setup --check");
      expect(error.message).not.toContain(privateValue);
      expect(error.message).not.toContain(PASSWORD);
      expect(error.cause).toBeUndefined();
    }
  });
});

test("native Node imports and inspects with react-server condition without Vite aliasing", () => {
  const application = resolveApplicationContext();
  const source = `
    import { inspectAdministrator } from ${JSON.stringify(new URL("../admin.ts", import.meta.url).href)};
    const query = async () => [
      {results: [{hasAdministrator: 0, hasUsableAdministrator: 0}]},
      {results: []},
    ];
    const result = await inspectAdministrator({email: 'native@example.com', query});
    if (result.status !== 'create' || !result.needsPassword) process.exit(1);
  `;
  const child = spawnSync(process.execPath, ["--conditions=react-server", "--input-type=module", "-e", source], {
    cwd: application.repoRoot,
    env: applicationEnvironment({ context: application }),
    encoding: "utf8",
    timeout: NATIVE_IMPORT_TIMEOUT_MS,
  });
  expect(child.stderr).toBe("");
  expect(child.status).toBe(0);
}, NATIVE_IMPORT_TIMEOUT_MS + 5_000);
