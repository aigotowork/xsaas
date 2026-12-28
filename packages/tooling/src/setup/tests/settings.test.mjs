import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseEnv } from "node:util";
import { pathToFileURL } from "node:url";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { resolveApplicationContext } from "../../application/context.mjs";
import { applicationEnvironment } from "../../application/launcher.mjs";

import { getConfigDefinitions } from "@xsaas/app/config/definitions.ts";
import { createEnvironmentSettings, getSetupExecutionEnvironment } from "../ui/settings.ts";
import { describeEnvironmentSetting, getEnvironmentSettingsCopy } from "../ui/frontend/components/environment-settings-copy.ts";

let projectRoot;
let settings;
const PRIVATE_VALUE = "synthetic-private-setting";

beforeEach(() => {
  projectRoot = mkdtempSync(join(tmpdir(), "setup-settings-test-"));
  settings = createEnvironmentSettings({ projectRoot, environment: {} });
});

afterEach(() => rmSync(projectRoot, { recursive: true, force: true }));

function request({ method = "GET", path = "/api/settings", body } = {}) {
  return settings.handle({ method, path, body });
}

function save(updates) {
  return request({ method: "POST", body: { updates } });
}

describe("private configuration editor", () => {
  test("lists canonical variables and configured scope while withholding all secret values", () => {
    writeFileSync(join(projectRoot, ".env"), `AUTH_SECRET='${PRIVATE_VALUE}'\nSETUP_ADMIN_PASSWORD='${PRIVATE_VALUE}'\nHTTPS_PROXY='http://synthetic:private@127.0.0.1:8123'\nSETUP_REPO='fixture/selected-app'\nNEXT_PUBLIC_SITE_URL='https://selected.example'\nSTRIPE_PRICE_FORK_MONTH='price_fixture'\n`);
    writeFileSync(join(projectRoot, "wrangler.jsonc"), '{// comment\n "vars":{"CLOUDFLARE_ACCOUNT_ID":"fixture-account", "CLOUDFLARE_ZONE_ID":"fixture-zone", "EMAIL_REPLY_TO":"reply@example.test"}}');
    const response = request();
    expect(response.status).toBe(200);
    expect(JSON.stringify(response.data)).not.toContain(PRIVATE_VALUE);
    expect(JSON.stringify(response.data)).not.toContain("synthetic:private");
    expect(response.data.scope).toEqual({ origin: "https://selected.example", repository: "fixture/selected-app", accountId: "fixture-account", zoneId: "fixture-zone" });
    expect(response.data.settings).toContainEqual(expect.objectContaining({ name: "AUTH_SECRET", sensitive: true, present: true, localPresent: true, source: "local" }));
    expect(response.data.settings.find((field) => field.name === "AUTH_SECRET")).not.toHaveProperty("value");
    expect(response.data.settings.find((field) => field.name === "AUTH_SECRET")).not.toHaveProperty("localValue");
    expect(response.data.settings).toContainEqual(expect.objectContaining({ name: "STRIPE_PRICE_FORK_MONTH", value: "price_fixture" }));
    expect(response.data.settings).toContainEqual(expect.objectContaining({ name: "EMAIL_REPLY_TO", source: "wrangler", value: "reply@example.test" }));
    expect(response.data.settings).toContainEqual(expect.objectContaining({ name: "CLOUDFLARE_QUEUE_IDS", editable: false }));
    expect(response.data.settings.length).toBeGreaterThan(getConfigDefinitions().length);
  });

  test("preserves comments, unrelated and multiline keys, and restricts the atomic saved file", () => {
    writeFileSync(join(projectRoot, ".env"), "# operator comment\r\nUNRELATED='line one\nline two' # retain\r\nAUTH_SECRET='old' # old note\r\nAUTH_SECRET='duplicate' # duplicate note\r\nEMAIL_FROM_NAME='old name'\r\n", { mode: 0o644 });
    const response = save([{ name: "AUTH_SECRET", operation: "replace", value: PRIVATE_VALUE }, { name: "EMAIL_FROM_NAME", operation: "replace", value: "Name # quoted\nsecond line" }]);
    expect(response.status).toBe(200);
    expect(JSON.stringify(response)).not.toContain(PRIVATE_VALUE);
    const content = readFileSync(join(projectRoot, ".env"), "utf8");
    expect(content).toContain("# operator comment\r\n");
    expect(content).toContain("UNRELATED='line one\nline two' # retain\r\n");
    expect(content).toContain("# old note");
    expect(content).toContain("# duplicate note");
    const parsed = parseEnv(content);
    expect(parsed.AUTH_SECRET === PRIVATE_VALUE).toBe(true);
    expect(parsed.EMAIL_FROM_NAME).toBe("Name # quoted\nsecond line");
    expect(statSync(join(projectRoot, ".env")).mode & 0o777).toBe(0o600);
  });

  test("reveals only one selected local secret and clears it without restoring duplicates", () => {
    save([{ name: "AUTH_SECRET", operation: "replace", value: PRIVATE_VALUE }, { name: "GOOGLE_CLIENT_SECRET", operation: "replace", value: "other-synthetic-secret" }]);
    const reveal = request({ method: "POST", path: "/api/settings/reveal", body: { name: "AUTH_SECRET" } });
    expect(reveal.status).toBe(200);
    expect(reveal.data.name).toBe("AUTH_SECRET");
    expect(reveal.data.value === PRIVATE_VALUE).toBe(true);
    expect(Object.keys(reveal.data)).toEqual(["name", "value"]);
    for (const body of [{ name: "AUTH_SECRET", names: ["GOOGLE_CLIENT_SECRET"] }, { name: "NEXT_PUBLIC_SITE_URL" }, { name: "NOT_SUPPORTED" }, { name: ["AUTH_SECRET", "GOOGLE_CLIENT_SECRET"] }]) {
      expect(request({ method: "POST", path: "/api/settings/reveal", body }).status).toBe(400);
    }
    const cleared = save([{ name: "AUTH_SECRET", operation: "clear" }]);
    expect(cleared.data.settings).toContainEqual(expect.objectContaining({ name: "AUTH_SECRET", present: false, localPresent: false }));
    expect(parseEnv(readFileSync(join(projectRoot, ".env"), "utf8")).AUTH_SECRET).toBe("");
    expect(request({ method: "POST", path: "/api/settings/reveal", body: { name: "AUTH_SECRET" } }).status).toBe(400);
  });

  test("makes process precedence explicit and never reveals an inherited secret", () => {
    settings = createEnvironmentSettings({ projectRoot, environment: { AUTH_SECRET: PRIVATE_VALUE, NEXT_PUBLIC_SITE_URL: "https://inherited.example", https_proxy: "http://inherited:private@127.0.0.1:8124" } });
    const result = save([{ name: "AUTH_SECRET", operation: "replace", value: "local-synthetic" }, { name: "NEXT_PUBLIC_SITE_URL", operation: "replace", value: "https://local.example" }, { name: "HTTPS_PROXY", operation: "replace", value: "http://127.0.0.1:8123" }]);
    expect(JSON.stringify(result)).not.toContain(PRIVATE_VALUE);
    expect(JSON.stringify(result)).not.toContain("inherited:private");
    expect(result.data.settings).toContainEqual(expect.objectContaining({ name: "NEXT_PUBLIC_SITE_URL", source: "process", value: "https://inherited.example", localValue: "https://local.example" }));
    expect(result.data.settings).toContainEqual(expect.objectContaining({ name: "HTTPS_PROXY", source: "process", present: true }));
    const revealed = request({ method: "POST", path: "/api/settings/reveal", body: { name: "AUTH_SECRET" } });
    expect(revealed.data.value === "local-synthetic").toBe(true);
    save([{ name: "AUTH_SECRET", operation: "clear" }]);
    expect(request().data.settings).toContainEqual(expect.objectContaining({ name: "AUTH_SECRET", source: "process", present: true, localPresent: false }));
    expect(request({ method: "POST", path: "/api/settings/reveal", body: { name: "AUTH_SECRET" } }).status).toBe(400);
  });

  test("rejects unsupported, duplicate, oversized and malformed updates before any write", () => {
    const invalid = [
      [{ name: "NODE_OPTIONS", operation: "replace", value: "--import=arbitrary" }],
      [{ name: "CLOUDFLARE_QUEUE_IDS", operation: "replace", value: "[]" }],
      [{ name: "AUTH_SECRET", operation: "replace", value: "a".repeat(8193) }],
      [{ name: "AUTH_SECRET", operation: "replace", value: "bad\0value" }],
      [{ name: "AUTH_SECRET", operation: "replace", value: "first" }, { name: "AUTH_SECRET", operation: "clear" }],
      [{ name: "HTTPS_PROXY", operation: "replace", value: "socks5://127.0.0.1:9999" }],
      [{ name: "HTTPS_PROXY", operation: "replace", value: "http://127.0.0.1:9999/path" }],
      [{ name: "AUTH_SECRET", operation: "clear", value: "unexpected" }],
      [],
    ];
    for (const updates of invalid) {
      expect(save(updates).status).toBe(400);
    }
    expect(() => readFileSync(join(projectRoot, ".env"))).toThrow();
    expect(request({ method: "DELETE" }).status).toBe(405);
    expect(request({ path: "/api/other" })).toBeUndefined();
  });

  test("rejects a symlink private file and reports parser failures without private contents", () => {
    const outside = join(projectRoot, "outside");
    writeFileSync(outside, `AUTH_SECRET='${PRIVATE_VALUE}'`);
    symlinkSync(outside, join(projectRoot, ".env"));
    expect(request()).toEqual({ status: 500, data: { error: "settings-file-unavailable" } });
    expect(save([{ name: "AUTH_SECRET", operation: "clear" }]).status).toBe(500);
    expect(readFileSync(outside, "utf8").includes(PRIVATE_VALUE)).toBe(true);
    rmSync(join(projectRoot, ".env"));
    writeFileSync(join(projectRoot, ".env"), `AUTH_SECRET='${PRIVATE_VALUE}`);
    const response = save([{ name: "AUTH_SECRET", operation: "clear" }]);
    expect(response).toEqual({ status: 500, data: { error: "settings-file-unavailable" } });
  });

  test("keeps complete localized field guidance for all canonical definitions and proxy aliases", () => {
    for (const locale of ["en", "zh", "es"]) {
      const copy = getEnvironmentSettingsCopy(locale);
      expect(copy.proxyHelp).toContain("SOCKS");
      expect(copy.proxyHelp).toContain("localhost");
      for (const definition of getConfigDefinitions()) {
        expect(describeEnvironmentSetting({ name: definition.name, locale })).not.toBe(definition.name);
      }
      expect(describeEnvironmentSetting({ name: "https_proxy", locale })).toBe(describeEnvironmentSetting({ name: "HTTPS_PROXY", locale }));
    }
  });
});

describe("private proxy execution", () => {
  test("reads each command's fresh private inputs, normalizes aliases and preserves inherited precedence", () => {
    save([{ name: "HTTPS_PROXY", operation: "replace", value: "http://127.0.0.1:8123" }, { name: "NO_PROXY", operation: "replace", value: "internal.example" }]);
    const first = getSetupExecutionEnvironment({ projectRoot, environment: {} });
    expect(first.HTTPS_PROXY).toBe("http://127.0.0.1:8123");
    expect(first.https_proxy).toBe(first.HTTPS_PROXY);
    expect(first.NO_PROXY.split(",")).toEqual(expect.arrayContaining(["internal.example", "localhost", "127.0.0.1", "::1"]));
    expect(first.NODE_USE_ENV_PROXY).toBe("1");
    save([{ name: "HTTPS_PROXY", operation: "replace", value: "http://127.0.0.1:8124" }]);
    expect(getSetupExecutionEnvironment({ projectRoot, environment: {} }).HTTPS_PROXY).toBe("http://127.0.0.1:8124");
    const inherited = getSetupExecutionEnvironment({ projectRoot, environment: { HTTPS_PROXY: "http://127.0.0.1:8125", https_proxy: "http://127.0.0.1:8126" } });
    expect(inherited.HTTPS_PROXY).toBe("http://127.0.0.1:8126");
    expect(inherited.https_proxy).toBe(inherited.HTTPS_PROXY);
  });

  test("rejects an invalid inherited or private proxy before startup without exposing credentials", () => {
    writeFileSync(join(projectRoot, ".env"), "HTTPS_PROXY='socks5://synthetic:private@127.0.0.1:8123'");
    expect(() => getSetupExecutionEnvironment({ projectRoot, environment: {} })).toThrow("Invalid local proxy configuration; review the HTTP(S) listener and port.");
    expect(() => getSetupExecutionEnvironment({ projectRoot, environment: { HTTPS_PROXY: "http://127.0.0.1:8123/path" } })).toThrow("Invalid local proxy configuration; review the HTTP(S) listener and port.");
  });

  test("actual Node fetch consumes saved HTTP proxy and bypasses loopback without external traffic", async () => {
    let proxyRequests = 0;
    const proxy = createServer((_request, response) => { proxyRequests += 1; response.end("proxy-fixture"); });
    proxy.on("connect", (_request, socket) => {
      proxyRequests += 1;
      socket.write("HTTP/1.1 200 Connection Established\r\n\r\n");
      socket.once("data", () => socket.end("HTTP/1.1 200 OK\r\nContent-Length: 13\r\nConnection: close\r\n\r\nproxy-fixture"));
    });
    const local = createServer((_request, response) => response.end("local-fixture"));
    proxy.listen(0, "127.0.0.1");
    local.listen(0, "127.0.0.1");
    await Promise.all([once(proxy, "listening"), once(local, "listening")]);
    try {
      save([{ name: "HTTP_PROXY", operation: "replace", value: `http://127.0.0.1:${proxy.address().port}` }]);
      const env = getSetupExecutionEnvironment({ projectRoot, environment: {} });
      const proxied = await runChild({ env, url: "http://unresolvable.settings-test.invalid/" });
      expect(proxied.code).toBe(0);
      expect(proxied.stdout).toBe("proxy-fixture");
      expect(proxyRequests).toBe(1);
      const direct = await runChild({ env, url: `http://127.0.0.1:${local.address().port}/` });
      expect(direct.code).toBe(0);
      expect(direct.stdout).toBe("local-fixture");
      expect(proxyRequests).toBe(1);
    } finally {
      proxy.closeAllConnections();
      local.closeAllConnections();
      await Promise.all([new Promise((resolve) => { proxy.close(resolve); }), new Promise((resolve) => { local.close(resolve); })]);
    }
  });

  test("native CLI restart preserves private proxy startup, terminal input, flags, report pipe and exit status", async () => {
    writeFileSync(join(projectRoot, ".env"), "HTTPS_PROXY='http://127.0.0.1:8123'\nAUTH_SECRET='synthetic-bootstrap-secret'\n");
    const entrypoint = join(projectRoot, "entry.mjs");
    const environmentModule = pathToFileURL(join(import.meta.dirname, "../environment.ts")).href;
    writeFileSync(entrypoint, `
      import { readFileSync, writeSync } from "node:fs";
      import { restartSetupWithEnvironment } from ${JSON.stringify(environmentModule)};
      const code = await restartSetupWithEnvironment({entrypoint: import.meta.filename, projectRoot: import.meta.dirname});
      if (code === undefined) {
        const receipt = {
          proxyLoaded: process.env.HTTPS_PROXY === "http://127.0.0.1:8123",
          secretLoaded: process.env.AUTH_SECRET === "synthetic-bootstrap-secret",
          proxyFlag: process.execArgv.includes("--use-env-proxy"),
          conditions: process.execArgv.includes("--conditions=react-server"),
          markerCleared: process.env.SETUP_INTERNAL_PROXY_BOOTSTRAPPED === undefined,
          input: readFileSync(0, "utf8"),
          args: process.argv.slice(2)
        };
        writeSync(3, JSON.stringify({report:"synthetic-safe-report"}) + "\\n");
        process.stdout.write(JSON.stringify(receipt));
        process.exitCode = 2;
      } else {
        process.exitCode = code;
      }
    `);
    const child = spawn(process.execPath, ["--conditions=react-server", entrypoint, "--check"], {
      cwd: projectRoot,
      env: applicationEnvironment({ context: resolveApplicationContext(), env: { SETUP_UI_REPORT_FD: "3" } }), stdio: ["pipe", "pipe", "pipe", "pipe"],
    });
    let stdout = "";
    let report = "";
    child.stdout.on("data", (chunk) => { stdout += chunk.toString(); });
    child.stdio[3].on("data", (chunk) => { report += chunk.toString(); });
    child.stderr.resume();
    child.stdin.end("synthetic-terminal-input");
    const [code] = await once(child, "close");
    expect(code).toBe(2);
    expect(JSON.parse(stdout)).toEqual({ proxyLoaded: true, secretLoaded: true, proxyFlag: true, conditions: true, markerCleared: true, input: "synthetic-terminal-input", args: ["--check"] });
    expect(JSON.parse(report)).toEqual({ report: "synthetic-safe-report" });
    expect(stdout).not.toContain("synthetic-bootstrap-secret");
  });
});

async function runChild({ env, url }) {
  const child = spawn(process.execPath, ["--use-env-proxy", "--input-type=module", "-e", "const response = await fetch(process.argv[1]); process.stdout.write(await response.text());", url], { env, stdio: ["ignore", "pipe", "pipe"] });
  let stdout = "";
  child.stdout.on("data", (chunk) => { stdout += chunk.toString(); });
  child.stderr.resume();
  const [code] = await once(child, "close");
  return { code, stdout };
}
