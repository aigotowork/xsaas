import assert from "node:assert/strict";
import { test, vi } from "vitest";
import { applyEdits, modify, parse } from "jsonc-parser";
import { inspectCloudflare, applyCloudflare, createSetupDatabase } from "../cloudflare.ts";
import { parseWranglerConfig } from "../../utils/parse-wrangler.mjs";

vi.mock("../../utils/parse-wrangler.mjs", () => ({ parseWranglerConfig: vi.fn() }));
const target = { projectName: "demo-project", hostname: "app.example.test", repository: "example/demo-project", email: "owner@example.test" };
const accountId = "selected-account";
const zoneId = "production-zone";
const publicKey = "test-public-widget-key";
const privateKey = "test-private-widget-key";
const apiToken = "test-authentication-only-token";
const timeout = 5_000;
const configSource = `{
  // Preserve this project comment and unrelated bindings.
  "name": "old-project", "account_id": "old-account",
  "routes": [{"pattern": "old.example.test", "custom_domain": true, "zone_id": "old-zone"}, "other.example.test/*"],
  "vars": {"OTHER_VAR": "keep", "FEATURE_TURNSTILE_ENABLED": "true"},
  "d1_databases": [{"binding": "ANOTHER_DB", "database_id": "another-db"}, {
    "binding": "D1_DB", "database_name": "old-db", "database_id": "old-db-id",
    // Keep application migrations on a project rename.
    "migrations_dir": "src/db/migrations", "migrations_pattern": "src/db/migrations/*/migration.sql", "remote": false
  }],
  "kv_namespaces": [{"binding": "KV_STORE", "id": "old-kv", "remote": false}, {"binding": "OAUTH_KV", "id": "old-kv"}, {"binding": "OTHER_KV", "id": "unrelated"}],
  "r2_buckets": [{"binding": "R2_BUCKET", "bucket_name": "old-media", "jurisdiction": "eu"}],
  "queues": {
    "producers": [{"binding": "OTHER_QUEUE", "queue": "other-queue"}, {"binding": "SCHEDULER_QUEUE", "queue": "old-scheduler"}],
    "consumers": [{"queue": "other-queue", "max_retries": 2}, {"queue": "old-scheduler", "max_batch_size": 20, "retry_delay": 60}]
  },
  "send_email": [{"name": "EMAIL", "remote": true, "allowed_sender_addresses": ["support@example.test"], "allowed_destination_addresses": ["inbox@example.test"]}],
  "images": {"binding": "IMAGES"}, "migrations": [{"tag": "original", "new_sqlite_classes": ["OriginalClass"]}]
}`;

test("selects the longest authenticated hostname boundary across zone pages and ignores stale template account", { timeout }, async (t) => {
  const fixture = await createFixture({ t });
  fixture.http.zones = [
    [{ id: "parent-zone", name: "example.test", account: { id: "parent-account" } }],
    [{ id: zoneId, name: target.hostname, account: { id: accountId } }],
  ];
  const inspection = await fixture.provider.inspectCloudflare(fixture.input);
  assert.equal(inspection.accountId, accountId);
  assert.equal(inspection.zoneId, zoneId);
  assert.ok(fixture.http.calls.some((call) => call.url.searchParams.get("page") === "2" && call.url.pathname.endsWith("/zones")));
  assert.ok(fixture.http.calls.filter((call) => call.url.pathname.includes("/accounts/")).every((call) => call.url.pathname.includes(`/accounts/${accountId}/`)));
  assert.equal(fixture.http.calls.filter((call) => call.method !== "GET").length, 0);
  assert.doesNotMatch(JSON.stringify(inspection), new RegExp(`${apiToken}|${privateKey}`));
});

test("rejects a lookalike domain and explicit account/zone mismatches before resource access", { timeout }, async (t) => {
  const fixture = await createFixture({ t });
  fixture.http.zones = [[{ id: zoneId, name: "notexample.test", account: { id: accountId } }]];
  await assert.rejects(fixture.provider.inspectCloudflare(fixture.input), /No authenticated Cloudflare zone/);
  fixture.http.zones = [[{ id: zoneId, name: "example.test", account: { id: accountId } }]];
  await assert.rejects(fixture.provider.inspectCloudflare({ ...fixture.input, env: { CLOUDFLARE_API_TOKEN: apiToken, CLOUDFLARE_ACCOUNT_ID: "different-account" } }), /does not match the account/);
  await assert.rejects(fixture.provider.inspectCloudflare({ ...fixture.input, env: { CLOUDFLARE_API_TOKEN: apiToken, CLOUDFLARE_ZONE_ID: "different-zone" } }), /does not match.*zone/);
  assert.ok(fixture.http.calls.every((call) => call.url.pathname === "/client/v4/zones"));
});

test("refuses a changed target before applying any inspected resource", { timeout }, async (t) => {
  const fixture = await createFixture({ t });
  const inspection = await fixture.provider.inspectCloudflare(fixture.input);
  fixture.http.calls.length = 0;
  await assert.rejects(fixture.provider.applyCloudflare({ ...fixture.input, target: { ...target, projectName: "another-product" }, inspection }), /target changed after inspection/);
  assert.equal(fixture.http.calls.length, 0);
});

test("creates exact missing resources once, shares KV, and preserves config comments, settings, and migrations", { timeout }, async (t) => {
  const fixture = await createFixture({ t });
  const inspection = await fixture.provider.inspectCloudflare(fixture.input);
  const changes = await fixture.provider.applyCloudflare({ ...fixture.input, inspection });
  const mutations = fixture.http.calls.filter((call) => call.method !== "GET");
  assert.equal(mutations.length, 8);
  assert.deepEqual(mutations.map((call) => call.body), [
    { name: target.projectName },
    { name: `${target.projectName}-db` }, { title: target.projectName }, { name: `${target.projectName}-media` },
    { queue_name: `${target.projectName}-scheduler` },
    { queue_name: `${target.projectName}-scheduler-dlq` },
    { name: target.projectName, mode: "managed", domains: [target.hostname] },
    { name: `notifications.${target.hostname}` },
  ]);
  assert.ok(mutations.every((call) => !/\/scripts(?:\/|$)|\/domains(?:\/|$)|\/deployments(?:\/|$)|\/versions(?:\/|$)|\/tokens(?:\/|$)|rotate_secret/.test(call.url.pathname)));
  assert.equal(changes.manualActions.length, 0);
  assert.deepEqual(changes.env, { NEXT_PUBLIC_TURNSTILE_SITE_KEY: publicKey, TURNSTILE_SECRET_KEY: privateKey });
  assert.doesNotMatch(JSON.stringify({ messages: changes.messages, manualActions: changes.manualActions }), new RegExp(`${publicKey}|${privateKey}|${apiToken}`));

  const text = patchConfig({ source: configSource, updates: changes.wrangler });
  const config = parse(text);
  assert.match(text, /Preserve this project comment/);
  assert.match(text, /Keep application migrations/);
  assert.equal(config.account_id, accountId);
  assert.equal(config.name, target.projectName);
  assert.equal(config.routes[0].pattern, target.hostname);
  assert.equal(config.routes[0].zone_id, zoneId);
  assert.equal(config.routes[1], "other.example.test/*");
  assert.deepEqual(config.vars, { OTHER_VAR: "keep", FEATURE_TURNSTILE_ENABLED: "true", CLOUDFLARE_ACCOUNT_ID: accountId, CLOUDFLARE_ZONE_ID: zoneId, CLOUDFLARE_QUEUE_IDS: JSON.stringify([{ accountId, name: `${target.projectName}-scheduler`, id: "created-queue" }, { accountId, name: `${target.projectName}-scheduler-dlq`, id: "created-queue-dlq" }]), EMAIL_FROM: `no-reply@notifications.${target.hostname}`, EMAIL_FROM_NAME: target.projectName, EMAIL_REPLY_TO: target.email });
  assert.deepEqual(config.d1_databases[0], parse(configSource).d1_databases[0]);
  assert.equal(config.d1_databases[1].database_name, `${target.projectName}-db`);
  assert.equal(config.d1_databases[1].database_id, "created-d1");
  assert.equal(config.d1_databases[1].migrations_dir, "src/db/migrations");
  assert.equal(config.d1_databases[1].migrations_pattern, "src/db/migrations/*/migration.sql");
  assert.equal(config.d1_databases[1].remote, false);
  assert.equal(config.kv_namespaces.find((binding) => binding.binding === "KV_STORE").id, "created-kv");
  assert.equal(config.kv_namespaces.find((binding) => binding.binding === "OAUTH_KV").id, "created-kv");
  assert.deepEqual(config.kv_namespaces.find((binding) => binding.binding === "OTHER_KV"), { binding: "OTHER_KV", id: "unrelated" });
  assert.equal(config.r2_buckets[0].jurisdiction, "eu");
  assert.equal(config.r2_buckets[0].bucket_name, `${target.projectName}-media`);
  assert.equal(config.queues.producers[1].queue, `${target.projectName}-scheduler`);
  assert.deepEqual(config.queues.consumers, [{ queue: "other-queue", max_retries: 2 }, { queue: `${target.projectName}-scheduler`, max_batch_size: 20, retry_delay: 60, dead_letter_queue: `${target.projectName}-scheduler-dlq` }]);
  assert.deepEqual(config.images, { binding: "IMAGES" });
  assert.deepEqual(config.migrations, parse(configSource).migrations);
  assert.equal(config.send_email[0].remote, false);
  assert.deepEqual(config.send_email[0].allowed_sender_addresses, ["support@example.test", `no-reply@notifications.${target.hostname}`]);
  assert.deepEqual(config.send_email[0].allowed_destination_addresses, ["inbox@example.test"]);

  await fixture.provider.applyCloudflare({ ...fixture.input, inspection });
  assert.equal(fixture.http.calls.filter((call) => call.method !== "GET").length, 8);
  const again = await fixture.provider.inspectCloudflare(fixture.input);
  await fixture.provider.applyCloudflare({ ...fixture.input, inspection: again });
  assert.equal(fixture.http.calls.filter((call) => call.method !== "GET").length, 8);
});

test("reuses exact resource names on later pages and R2 cursors instead of trusting configured IDs", { timeout }, async (t) => {
  const fixture = await createFixture({ t });
  fixture.http.resources = existingResources();
  fixture.http.paginate = true;
  const inspection = await fixture.provider.inspectCloudflare(fixture.input);
  const changes = await fixture.provider.applyCloudflare({ ...fixture.input, inspection });
  assert.equal(fixture.http.calls.filter((call) => call.method !== "GET").length, 0);
  assert.equal(changes.manualActions.length, 0);
  const config = parse(patchConfig({ source: configSource, updates: changes.wrangler }));
  assert.equal(config.d1_databases[1].database_id, "existing-d1");
  assert.equal(config.kv_namespaces[0].id, "existing-kv");
  assert.deepEqual(JSON.parse(config.vars.CLOUDFLARE_QUEUE_IDS), [
    { accountId, name: `${target.projectName}-scheduler`, id: "existing-queue" },
    { accountId, name: `${target.projectName}-scheduler-dlq`, id: "existing-queue-dlq" },
  ]);
  assert.ok(fixture.http.calls.some((call) => call.url.searchParams.get("cursor") === "next-buckets"));
  assert.ok(fixture.http.calls.some((call) => call.url.pathname.endsWith("/queues") && call.url.searchParams.get("page") === "2"));
});

test("replaces stale Queue metadata with selected-account IDs for configured queues only", { timeout }, async (t) => {
  const fixture = await createFixture({ t });
  const config = parse(configSource);
  config.vars.CLOUDFLARE_QUEUE_IDS = JSON.stringify([{ accountId: "previous-account", name: "old-scheduler", id: "stale-id" }]);
  vi.mocked(parseWranglerConfig).mockReturnValue(config);
  fixture.http.resources = existingResources();
  fixture.http.resources.queues.push(
    { queue_name: "other-queue", queue_id: "other-queue-id" },
    { queue_name: "unbound-queue", queue_id: "unbound-queue-id" },
  );
  const inspection = await fixture.provider.inspectCloudflare(fixture.input);
  const before = fixture.http.calls.length;
  const changes = await fixture.provider.applyCloudflare({ ...fixture.input, inspection });
  const updated = parse(patchConfig({ source: JSON.stringify(config), updates: changes.wrangler }));
  assert.deepEqual(JSON.parse(updated.vars.CLOUDFLARE_QUEUE_IDS), [
    { accountId, name: `${target.projectName}-scheduler`, id: "existing-queue" },
    { accountId, name: `${target.projectName}-scheduler-dlq`, id: "existing-queue-dlq" },
    { accountId, name: "other-queue", id: "other-queue-id" },
  ]);
  assert.equal(fixture.http.calls.length, before);
  assert.match(inspection.checkActions.join(" "), /vars\.CLOUDFLARE_QUEUE_IDS/);
  assert.ok(inspection.findings.some((finding) => finding.code === "queue.metadata" && finding.kind === "automatic"));
  assert.ok(!changes.findings.some((finding) => finding.status === "pending" && finding.kind === "automatic"));
});

test("an app with D1 and KV never inspects or creates undeclared capabilities", { timeout }, async (t) => {
  const fixture = await createFixture({ t });
  const full = parse(configSource);
  const config = {
    name: full.name, routes: full.routes, vars: { FEATURE_TURNSTILE_ENABLED: "false" },
    d1_databases: full.d1_databases,
    kv_namespaces: full.kv_namespaces.filter((binding) => binding.binding !== "OAUTH_KV"),
  };
  vi.mocked(parseWranglerConfig).mockReturnValue(config);
  const inspection = await inspectCloudflare(fixture.input);
  const changes = await applyCloudflare({ ...fixture.input, inspection });
  const updated = parse(patchConfig({ source: JSON.stringify(config), updates: changes.wrangler }));
  assert.equal(changes.manualActions.length, 0);
  assert.ok(fixture.http.calls.every((call) => !/r2|queues|widgets|email|images/.test(call.url.pathname)));
  assert.deepEqual(fixture.http.calls.filter((call) => call.method !== "GET").map((call) => call.body), [
    { name: target.projectName }, { name: `${target.projectName}-db` }, { title: target.projectName },
  ]);
  for (const key of ["r2_buckets", "queues", "send_email", "images"]) {
    assert.equal(updated[key], undefined);
  }
  assert.ok(!updated.kv_namespaces.some((binding) => binding.binding === "OAUTH_KV"));
  assert.equal(updated.vars.EMAIL_FROM, undefined);
  assert.equal(updated.vars.CLOUDFLARE_QUEUE_IDS, undefined);
  assert.deepEqual(changes.env, {});
});

test("an undeclared Turnstile choice is rejected before authentication or resource reads", { timeout }, async (t) => {
  const fixture = await createFixture({ t });
  const config = parse(configSource);
  delete config.vars.FEATURE_TURNSTILE_ENABLED;
  vi.mocked(parseWranglerConfig).mockReturnValue(config);
  const run = vi.fn();
  await assert.rejects(inspectCloudflare({ ...fixture.input, env: {}, run }), /Select FEATURE_TURNSTILE_ENABLED/);
  assert.equal(run.mock.calls.length, 0);
  assert.equal(fixture.http.calls.length, 0);
});

test("permission failures are not interpreted as absence and successful resource results survive Email Sending failure", { timeout }, async (t) => {
  const fixture = await createFixture({ t });
  fixture.http.failures.set("GET storage/kv/namespaces", 403);
  fixture.http.failures.set("GET challenges/widgets", 403);
  fixture.http.failures.set("POST email/sending/subdomains", 403);
  fixture.http.failures.set("GET images/v1/stats", 402);
  const inspection = await fixture.provider.inspectCloudflare(fixture.input);
  const changes = await fixture.provider.applyCloudflare({ ...fixture.input, inspection });
  assert.equal(changes.manualActions.length, 3);
  assert.match(changes.manualActions.join(" "), /HTTP 403.*Workers KV Storage/);
  assert.match(changes.manualActions.join(" "), /Email Sending.*HTTP 403/);
  assert.match(inspection.messages.join(" "), /Images API.*HTTP 402/);
  assert.match(inspection.messages.join(" "), /never activates a paid plan/);
  assert.doesNotMatch(JSON.stringify({ inspection, changes }), /raw-secret-from-error/);
  assert.deepEqual(changes.wrangler, []);
  assert.match(changes.messages.join(" "), /Created D1/);
  assert.match(changes.messages.join(" "), /Created R2/);
  assert.match(changes.messages.join(" "), /Created Queue/);
  assert.ok(fixture.http.calls.filter((call) => call.method !== "GET").every((call) => !/kv|widgets|images/.test(call.url.pathname)));
});

test("preserves existing widget settings/domains and retains only its matching env secret without rotation", { timeout }, async (t) => {
  const fixture = await createFixture({ t });
  fixture.http.resources = existingResources();
  fixture.http.resources.widgets[0] = { sitekey: publicKey, name: target.projectName, mode: "invisible", domains: ["existing.example.test"], bot_fight_mode: true, clearance_level: "interactive", ephemeral_id: true, offlabel: true };
  const input = { ...fixture.input, env: { ...fixture.input.env, NEXT_PUBLIC_TURNSTILE_SITE_KEY: publicKey, TURNSTILE_SECRET_KEY: "matching-env-private-key" } };
  const inspection = await fixture.provider.inspectCloudflare(input);
  const changes = await fixture.provider.applyCloudflare({ ...input, inspection });
  const updates = fixture.http.calls.filter((call) => call.method !== "GET");
  assert.equal(updates.length, 1);
  assert.equal(updates[0].method, "PUT");
  assert.deepEqual(updates[0].body, { name: target.projectName, mode: "managed", domains: ["existing.example.test", target.hostname], bot_fight_mode: true, clearance_level: "interactive", ephemeral_id: true, offlabel: true });
  assert.equal(changes.env.TURNSTILE_SECRET_KEY, "matching-env-private-key");
  assert.equal(changes.manualActions.length, 0);
});

test("a new or different widget never inherits another site's env secret", { timeout }, async (t) => {
  const fixture = await createFixture({ t });
  fixture.http.resources = existingResources();
  delete fixture.http.resources.widgets[0].secret;
  const input = { ...fixture.input, env: { ...fixture.input.env, NEXT_PUBLIC_TURNSTILE_SITE_KEY: "different-site", TURNSTILE_SECRET_KEY: "unrelated-private-key" } };
  const inspection = await fixture.provider.inspectCloudflare(input);
  const changes = await fixture.provider.applyCloudflare({ ...input, inspection });
  assert.equal(changes.env.TURNSTILE_SECRET_KEY, undefined);
  assert.match(changes.manualActions.join(" "), /Retrieve.*Turnstile secret/);
  assert.equal(fixture.http.calls.filter((call) => call.method !== "GET").length, 0);
});

test("captures Wrangler OAuth JSON through the supplied runner without exporting authentication", { timeout }, async (t) => {
  const fixture = await createFixture({ t });
  const commands = [];
  const input = { ...fixture.input, env: {}, run: async (command) => {
    commands.push(command);
    return { code: 0, stdout: JSON.stringify({ type: "oauth", token: apiToken }), stderr: "" };
  } };
  const inspection = await fixture.provider.inspectCloudflare(input);
  const changes = await fixture.provider.applyCloudflare({ ...input, inspection });
  assert.equal(commands.length, 1);
  assert.equal(commands[0].command, "pnpm");
  assert.deepEqual(commands[0].args, ["exec", "wrangler", "auth", "token", "--json"]);
  assert.equal(changes.env.CLOUDFLARE_API_TOKEN, undefined);
  assert.doesNotMatch(JSON.stringify({ inspection, changes }), new RegExp(apiToken));
});

test("missing auth and denied zone access return actionable checks without mutations", { timeout }, async (t) => {
  const fixture = await createFixture({ t });
  const input = { ...fixture.input, env: {}, run: async () => ({ code: 1, stdout: "raw-secret-from-error", stderr: "raw-secret-from-error" }) };
  const unauthenticated = await fixture.provider.inspectCloudflare(input);
  assert.match(unauthenticated.manualActions.join(" "), /wrangler login/);
  assert.equal(fixture.http.calls.length, 0);
  assert.deepEqual((await fixture.provider.applyCloudflare({ ...input, inspection: unauthenticated })).wrangler, []);
  fixture.http.failures.set("GET zones", 403);
  const denied = await fixture.provider.inspectCloudflare(fixture.input);
  assert.equal(denied.accountId, undefined);
  assert.match(denied.manualActions.join(" "), /Zone Read/);
  assert.equal(fixture.http.calls.length, 1);
});

test("a timeout preserves partial results and refuses a changed apply target", { timeout }, async (t) => {
  const fixture = await createFixture({ t });
  fixture.http.failures.set("POST d1/database", "timeout");
  const inspection = await fixture.provider.inspectCloudflare(fixture.input);
  await assert.rejects(fixture.provider.applyCloudflare({ ...fixture.input, target: { ...target, hostname: "other.example.test" }, inspection }), /target changed/);
  assert.equal(fixture.http.calls.filter((call) => call.method !== "GET").length, 0);
  const changes = await fixture.provider.applyCloudflare({ ...fixture.input, inspection });
  assert.match(changes.manualActions.join(" "), /timed out.*may already have created/);
  assert.deepEqual(changes.wrangler, []);
  assert.match(changes.messages.join(" "), /Created KV/);
  const count = fixture.http.calls.length;
  await fixture.provider.applyCloudflare({ ...fixture.input, inspection });
  assert.equal(fixture.http.calls.length, count, "an unknown write outcome requires a fresh inspection");
});

test("disabled Email Sending is reported without deleting or recreating the domain", { timeout }, async (t) => {
  const fixture = await createFixture({ t });
  fixture.http.resources = existingResources();
  fixture.http.resources.email[0].enabled = false;
  const inspection = await fixture.provider.inspectCloudflare(fixture.input);
  const changes = await fixture.provider.applyCloudflare({ ...fixture.input, inspection });
  assert.match(changes.manualActions.join(" "), /exists but is disabled/);
  assert.equal(fixture.http.calls.filter((call) => call.method !== "GET").length, 0);
});

test("an unverified Images API does not prevent otherwise complete setup", { timeout }, async (t) => {
  const fixture = await createFixture({ t });
  fixture.http.resources = existingResources();
  fixture.http.failures.set("GET images/v1/stats", 403);
  const inspection = await fixture.provider.inspectCloudflare(fixture.input);
  const changes = await fixture.provider.applyCloudflare({ ...fixture.input, inspection });
  assert.equal(inspection.manualActions.length, 0);
  assert.equal(changes.manualActions.length, 0);
  assert.ok(changes.wrangler.length > 0);
  assert.match(inspection.messages.join(" "), /Images API.*HTTP 403/);
  assert.match(inspection.messages.join(" "), /notice does not block setup/);
  assert.match(inspection.messages.join(" "), /S3 keys will not fix it/);
  assert.ok(inspection.findings.some((finding) => finding.code === "images.optional" && finding.kind === "notice"));
  assert.ok(fixture.http.calls.findIndex((call) => call.url.pathname.endsWith("/images/v1/stats")) > fixture.http.calls.findLastIndex((call) => call.url.pathname.includes("/challenges/widgets")));
});

test("core create failures withhold every Wrangler patch and a fresh inspection reuses partial successes", { timeout }, async (t) => {
  const fixture = await createFixture({ t });
  fixture.http.failures.set("POST queues", 403);
  const inspection = await fixture.provider.inspectCloudflare(fixture.input);
  const partial = await fixture.provider.applyCloudflare({ ...fixture.input, inspection });
  assert.deepEqual(partial.wrangler, []);
  assert.match(partial.manualActions.join(" "), /Queue.*HTTP 403/);
  assert.match(partial.messages.join(" "), /Created D1/);
  assert.match(partial.messages.join(" "), /Created KV/);
  assert.match(partial.messages.join(" "), /Created R2/);
  fixture.http.failures.delete("POST queues");
  const before = fixture.http.calls.length;
  const refreshed = await fixture.provider.inspectCloudflare(fixture.input);
  const completed = await fixture.provider.applyCloudflare({ ...fixture.input, inspection: refreshed });
  assert.equal(completed.manualActions.length, 0);
  assert.ok(completed.wrangler.length > 0);
  assert.deepEqual(fixture.http.calls.slice(before).filter((call) => call.method !== "GET").map((call) => call.body), [
    { queue_name: `${target.projectName}-scheduler` },
    { queue_name: `${target.projectName}-scheduler-dlq` },
  ]);
});

test("check exposes missing resources and config drift without retaining planned work as apply blockers", { timeout }, async (t) => {
  const fixture = await createFixture({ t });
  const inspection = await fixture.provider.inspectCloudflare(fixture.input);
  assert.equal(inspection.manualActions.length, 0);
  assert.equal(inspection.checkActions.filter((action) => /Create (Worker|D1|KV|R2|Queue) /.test(action)).length, 6);
  assert.match(inspection.checkActions.join(" "), /Turnstile.*production hostname/);
  assert.match(inspection.checkActions.join(" "), /Email Sending notifications\.app\.example\.test/);
  assert.match(inspection.checkActions.join(" "), /Update wrangler\.jsonc/);
  assert.equal(fixture.http.calls.filter((call) => call.method !== "GET").length, 0);
  const changes = await fixture.provider.applyCloudflare({ ...fixture.input, inspection });
  assert.equal(changes.manualActions.length, 0);
  vi.mocked(parseWranglerConfig).mockReturnValue(parse(patchConfig({ source: configSource, updates: changes.wrangler })));
  const complete = await fixture.provider.inspectCloudflare({ ...fixture.input, env: { ...fixture.input.env, ...changes.env } });
  assert.deepEqual(complete.checkActions, []);
});

test("check detects widget hostname/mode, disabled email and stale declared binding IDs", { timeout }, async (t) => {
  const fixture = await createFixture({ t });
  fixture.http.resources = existingResources();
  fixture.http.resources.widgets[0].domains = ["another.example.test"];
  fixture.http.resources.widgets[0].mode = "invisible";
  fixture.http.resources.email[0].enabled = false;
  const inspection = await fixture.provider.inspectCloudflare(fixture.input);
  const pending = inspection.checkActions.join(" ");
  assert.match(pending, /managed mode.*production hostname/);
  assert.match(pending, /Enable Email Sending/);
  assert.match(pending, /d1_databases\.1\.database_id/);
  assert.match(pending, /kv_namespaces\.1\.id/);
  assert.equal(fixture.http.calls.filter((call) => call.method !== "GET").length, 0);
});

test("routes administrator parameter batches to the verified project database without exposing credentials", { timeout }, async (t) => {
  const fixture = await createFixture({ t });
  fixture.http.resources = existingResources();
  const inspection = await inspectCloudflare(fixture.input);
  const query = createSetupDatabase({ inspection });
  const batch = [{ sql: "SELECT ? AS ready", params: ["synthetic-private-parameter"] }, { sql: "SELECT 2 AS ready", params: [] }];
  const result = await query(batch);
  assert.deepEqual(result, [{ results: [{ ready: true }] }, { results: [{ ready: true }] }]);
  const call = fixture.http.calls.at(-1);
  assert.equal(call.url.pathname, `/client/v4/accounts/${accountId}/d1/database/existing-d1/query`);
  assert.deepEqual(call.body, { batch });
  assert.doesNotMatch(JSON.stringify(inspection), /synthetic-private-parameter/);
});

test("cannot query a missing or uninspected database and redacts failed D1 responses", { timeout }, async (t) => {
  const fixture = await createFixture({ t });
  let inspection = await inspectCloudflare(fixture.input);
  await assert.rejects(createSetupDatabase({ inspection })([{ sql: "SELECT 1", params: [] }]), /not prepared/);
  fixture.http.resources = existingResources();
  inspection = await inspectCloudflare(fixture.input);
  fixture.http.failures.set("POST d1/database/existing-d1/query", 403);
  await assert.rejects(createSetupDatabase({ inspection })([{ sql: "SELECT ?", params: ["synthetic-private-parameter"] }]), (error) => {
    assert.doesNotMatch(error.message, /raw-secret|synthetic-private/);
    assert.match(error.message, /D1 permissions/);
    assert.equal(error.cause, undefined);
    return true;
  });
});

test("preserves safe D1 diagnoses across provider, batch, JSON and proxy failures", { timeout }, async (t) => {
  const fixture = await createFixture({ t });
  fixture.http.resources = existingResources();
  const inspection = await inspectCloudflare(fixture.input);
  const query = createSetupDatabase({ inspection });
  const cases = [
    { code: "schema-missing", response: () => Response.json({ success: false, errors: [{ code: 7500, message: "no such table: synthetic-private-table" }] }, { status: 400 }) },
    { code: "schema-missing", response: () => ok({ result: [{ success: false, error: "no such column: synthetic-private-column" }] }) },
    { code: "query-transport", response: () => Response.json({ success: false, errors: [{ message: "SQLITE_ERROR syntax error: synthetic-private-query" }] }, { status: 400 }) },
    { code: "result-shape", response: () => ok({ result: { unexpected: "synthetic-private-result" } }) },
    { code: "result-shape", response: () => new Response("synthetic-private-html", { status: 200 }) },
    { code: "network", response: () => new Response("synthetic-private-gateway", { status: 502 }) },
    { code: "network", response: () => { throw new Error("fetch failed: synthetic-private-proxy"); } },
  ];
  for (const { code, response } of cases) {
    fixture.http.queryResponse = response;
    await assert.rejects(query([{ sql: "SELECT ?", params: ["synthetic-private-parameter"] }]), (error) => {
      assert.equal(error.administratorCode, code);
      assert.equal(error.cause, undefined);
      assert.doesNotMatch(JSON.stringify(error), /synthetic-private/);
      assert.doesNotMatch(error.message, /synthetic-private/);
      return true;
    });
  }
});

test("retains a D1 discovery network failure when no database could be inspected", { timeout }, async (t) => {
  const fixture = await createFixture({ t });
  fixture.http.failures.set("GET d1/database", "timeout");
  const inspection = await inspectCloudflare(fixture.input);
  await assert.rejects(createSetupDatabase({ inspection })([{ sql: "SELECT 1", params: [] }]), (error) => {
    assert.equal(error.administratorCode, "network");
    assert.doesNotMatch(error.message, /raw-secret/);
    return true;
  });
});

async function createFixture({ t }) {
  vi.mocked(parseWranglerConfig).mockReturnValue(parse(configSource));
  const provider = { inspectCloudflare, applyCloudflare };
  const http = { calls: [], failures: new Map(), zones: [[{ id: zoneId, name: "example.test", account: { id: accountId } }]], resources: { workers: [], d1: [], kv: [], r2: [], queues: [], widgets: [], email: [] }, paginate: false };
  const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (url, options) => respond({ http, url, options }));
  t.onTestFinished(() => {
    fetchMock.mockRestore();
  });
  const input = { target, env: { CLOUDFLARE_API_TOKEN: apiToken }, run: async () => { throw new Error("API-token inspection must not run Wrangler"); } };
  return { provider, http, input };
}

function respond({ http, url, options }) {
  assert.ok(options.signal instanceof AbortSignal);
  assert.equal(options.redirect, "error");
  assert.equal(options.headers.Authorization, `Bearer ${apiToken}`);
  const parsedUrl = new URL(url);
  assert.equal(parsedUrl.origin, "https://api.cloudflare.com");
  if (parsedUrl.pathname.endsWith("/r2/buckets")) {
    assert.equal(options.headers["cf-r2-jurisdiction"], "eu");
  }
  const call = { url: parsedUrl, method: options.method, body: options.body ? JSON.parse(options.body) : undefined };
  http.calls.push(call);
  const endpoint = parsedUrl.pathname.replace(/^\/client\/v4\/(?:accounts\/[^/]+\/|zones\/[^/]+\/)?/, "");
  const failure = http.failures.get(`${call.method} ${endpoint}`);
  if (failure === "timeout") {
    throw new DOMException("raw-secret-from-error", "TimeoutError");
  }
  if (failure) {
    return Response.json({ success: false, errors: [{ code: failure === 403 ? 10000 : 9999, message: "raw-secret-from-error" }] }, { status: failure });
  }
  if (endpoint === "zones") {
    const page = Number(parsedUrl.searchParams.get("page") ?? 1);
    return ok({ result: http.zones[page - 1], resultInfo: { total_pages: http.zones.length } });
  }
  if (endpoint === "images/v1/stats") {
    return ok({ result: { count: { current: 0, allowed: 100 } } });
  }
  if (endpoint === "d1/database/existing-d1/query") {
    if (http.queryResponse) {
      return http.queryResponse();
    }
    assert.ok(!Array.isArray(call.body) && Array.isArray(call.body.batch), "The D1 REST API requires an object with a batch array");
    assert.ok(call.body.batch.every((query) => typeof query.sql === "string" && Array.isArray(query.params)));
    return ok({ result: call.body.batch.map(() => ({ success: true, results: [{ ready: true }] })) });
  }
  return resourceResponse({ http, call, endpoint });
}

function resourceResponse({ http, call, endpoint }) {
  const paths = { "workers/workers": "workers", "d1/database": "d1", "storage/kv/namespaces": "kv", "r2/buckets": "r2", queues: "queues", "challenges/widgets": "widgets", "email/sending/subdomains": "email" };
  if (endpoint.startsWith("challenges/widgets/")) {
    assert.equal(endpoint, `challenges/widgets/${publicKey}`);
    if (call.method === "PUT") {
      http.resources.widgets[0] = { ...http.resources.widgets[0], ...call.body };
    }
    return ok({ result: http.resources.widgets[0] });
  }
  const kind = paths[endpoint];
  assert.ok(kind, `Unexpected API endpoint ${endpoint}`);
  if (call.method === "POST") {
    const created = { workers: { ...call.body, id: "created-worker" }, d1: { ...call.body, uuid: "created-d1" }, kv: { ...call.body, id: "created-kv" }, r2: call.body, queues: { ...call.body, queue_id: call.body.queue_name?.endsWith("-dlq") ? "created-queue-dlq" : "created-queue" }, widgets: { ...call.body, sitekey: publicKey, secret: privateKey }, email: { ...call.body, enabled: true } }[kind];
    assert.ok(created, "Only supported resource creation is allowed");
    http.resources[kind].push(created);
    return ok({ result: created });
  }
  return pageResponse({ http, call, kind });
}

function pageResponse({ http, call, kind }) {
  const values = http.resources[kind];
  const laterPage = call.url.searchParams.get("page") === "2" || call.url.searchParams.get("cursor") === "next-buckets";
  const selected = http.paginate && !laterPage ? [] : values;
  if (kind === "r2") {
    return ok({ result: { buckets: selected, ...(http.paginate && !laterPage ? { cursor: "next-buckets" } : {}) } });
  }
  return ok({ result: selected, resultInfo: { total_pages: http.paginate ? 2 : 1 } });
}

function existingResources() {
  return {
    workers: [{ id: "existing-worker", name: target.projectName }],
    d1: [{ name: `${target.projectName}-db`, uuid: "existing-d1" }],
    kv: [{ title: target.projectName, id: "existing-kv" }],
    r2: [{ name: `${target.projectName}-media` }],
    queues: [
      { queue_name: `${target.projectName}-scheduler`, queue_id: "existing-queue" },
      { queue_name: `${target.projectName}-scheduler-dlq`, queue_id: "existing-queue-dlq" },
    ],
    widgets: [{ name: target.projectName, sitekey: publicKey, secret: privateKey, domains: [target.hostname], mode: "managed" }],
    email: [{ name: `notifications.${target.hostname}`, enabled: true }],
  };
}

function ok({ result, resultInfo }) {
  return Response.json({ success: true, result, ...(resultInfo ? { result_info: resultInfo } : {}) });
}

function patchConfig({ source, updates }) {
  let result = source;
  for (const update of updates) {
    result = applyEdits(result, modify(result, update.path, update.value, { formattingOptions: { insertSpaces: true, tabSize: 2 } }));
  }
  return result;
}
