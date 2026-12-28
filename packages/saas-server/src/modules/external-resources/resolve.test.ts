/** @aiPurpose Pin external-resource identity, safe fallback, fork portability and historical Stripe scope. */
import { describe, expect, test } from "vitest";

import type { ProviderScope } from "@xsaas/saas-server/modules/billing/commerce/index.ts";
import type { ExternalResource, ExternalResourceInput, ResourceKind, StripeObjectKind } from "./contracts";
import { buildStripeObjectLink } from "./stripe";
import { resolveExternalResources, selectExternalResources } from "./resolve";

describe("external resource directory", () => {
  test("credential identity determines current links while explicit expected scope remains visible", () => {
    const input = fixture();
    input.stripe = { accountId: "acct_Expected", credentialAccountId: "acct_Actual", mode: "test", expectedMode: "live", priceKeys: [] };
    const stripe = resource({ resources: resolveExternalResources({ input }), kind: "stripe" });
    expect(stripe.target).toEqual({ name: "acct_Actual", accountId: "acct_Actual", mode: "test" });
    expect(stripe.stripeIdentity).toEqual({ source: "credentials", configuredAccountId: "acct_Expected", expectedMode: "live", conflict: true });
    expect(stripe.actions.every((action) => action.href.startsWith("https://dashboard.stripe.com/acct_Actual/test") && action.missingKeys.length === 0)).toBe(true);
  });

  test.each([undefined, "acct_Invalid/path", "acct_Invalid\n"])("unverified or invalid credential account %j preserves configured fallback", (credentialAccountId) => {
    const input = fixture();
    input.stripe = { accountId: "acct_Expected", credentialAccountId, mode: "live", expectedMode: "live", priceKeys: [] };
    const stripe = resource({ resources: resolveExternalResources({ input }), kind: "stripe" });
    expect(stripe.target.accountId).toBe("acct_Expected");
    expect(stripe.stripeIdentity).toMatchObject({ source: "configuration", conflict: false });
  });

  test("matching identity is verified and a mode conflict is independent of account discovery", () => {
    const input = fixture();
    input.stripe = { accountId: "acct_Matching", credentialAccountId: "acct_Matching", mode: "test", expectedMode: "test", priceKeys: [] };
    expect(resource({ resources: resolveExternalResources({ input }), kind: "stripe" }).stripeIdentity).toMatchObject({ source: "credentials", conflict: false });
    input.stripe = { mode: "test", expectedMode: "live", priceKeys: [] };
    expect(resource({ resources: resolveExternalResources({ input }), kind: "stripe" }).stripeIdentity).toMatchObject({ source: "configuration", conflict: true });
  });

  test("classifies configured services and selects the same instances by context", () => {
    const resources = resolveExternalResources({ input: fixture() });
    expect(resources).toHaveLength(15);
    expect(new Set(resources.map(({ id }) => id)).size).toBe(resources.length);
    expect(selectExternalResources({ resources, area: "config" })).toEqual(resources);
    expect(selectExternalResources({ resources, area: "billing" }).map(({ kind }) => kind)).toEqual(["stripe"]);
    expect(selectExternalResources({ resources, area: "seo" }).map(({ kind }) => kind)).toEqual(["dns", "analytics", "searchConsole"]);
    expect(selectExternalResources({ resources, area: "scheduler" }).map(({ kind }) => kind)).toEqual(["worker", "queue"]);
    expect(selectExternalResources({ resources, area: "auth" }).map(({ kind }) => kind)).toEqual(["kv", "turnstile", "googleOAuth"]);
    expect(resources.find(({ kind }) => kind === "stripe")).toMatchObject({ provider: "stripe", category: "billing" });
    expect(selectExternalResources({ resources, area: "database" })[0]).toBe(resources.find(({ kind }) => kind === "d1"));
  });

  test("unconfigured services keep honest platform fallbacks and precise missing keys", () => {
    const input = fixture();
    input.cloudflare = { metadata: { databases: [], namespaces: [], buckets: [], queues: [], images: false, email: false } };
    input.stripe = { mode: "test", priceKeys: [] };
    input.google = {};
    input.github = {};
    const resources = resolveExternalResources({ input });
    expect(resources.every(({ actions }) => actions.every(({ scope }) => scope === "service"))).toBe(true);
    expect(resources.map(({ kind }) => kind)).not.toContain("images");
    expect(resources.map(({ kind }) => kind)).not.toContain("emailSending");
    expect(resources.map(({ kind }) => kind)).not.toContain("emailRouting");
    expect(resource({ resources, kind: "worker" }).actions[0]?.missingKeys).toEqual(["CLOUDFLARE_ACCOUNT_ID", "wrangler.name"]);
    expect(resource({ resources, kind: "d1" }).actions[0]?.missingKeys).toContain("wrangler.d1_databases.database_id");
    expect(resource({ resources, kind: "stripe" }).actions[0]).toMatchObject({ href: "https://dashboard.stripe.com/test", missingKeys: ["STRIPE_ACCOUNT_ID"] });
    expect(resource({ resources, kind: "analytics" }).actions[0]?.missingKeys).toEqual(["GOOGLE_ANALYTICS_PROPERTY_ID"]);
    expect(resource({ resources, kind: "googleOAuth" }).actions[0]?.missingKeys).toEqual(["GOOGLE_CLOUD_PROJECT_ID"]);
    expect(resource({ resources, kind: "github" }).actions[0]?.missingKeys).toEqual(["GITHUB_REPOSITORY"]);
  });

  test.each(["orchard-api", "fork_2049"])("locates forked deployment %s from supplied identities", (name) => {
    const input = fixture();
    input.cloudflare.metadata.workerName = name;
    input.cloudflare.metadata.buckets = [{ name: `${name.replaceAll("_", "-")}-media`, bindings: ["CUSTOM_MEDIA"] }];
    input.github.repository = `example-team/${name}`;
    const resources = resolveExternalResources({ input });
    const worker = resource({ resources, kind: "worker" });
    expect(worker.target.name).toBe(name);
    expect(worker.actions[0]).toMatchObject({ href: `https://dash.cloudflare.com/${input.cloudflare.accountId}/workers/services/view/${name}/production`, scope: "resource", missingKeys: [] });
    const bucket = input.cloudflare.metadata.buckets[0];
    expect(resource({ resources, kind: "r2" }).actions[0]?.href).toContain(`/r2/default/buckets/${bucket?.name}`);
    expect(resource({ resources, kind: "r2" }).bindings).toEqual(["CUSTOM_MEDIA"]);
    expect(resource({ resources, kind: "github" }).actions.find(({ id }) => id === "actions")?.href).toBe(`https://github.com/${input.github.repository}/actions`);
  });

  test("missing account cannot produce precise Cloudflare links", () => {
    const input = fixture();
    delete input.cloudflare.accountId;
    const resources = resolveExternalResources({ input }).filter(({ provider }) => provider === "cloudflare");
    for (const { actions } of resources) {
      for (const action of actions) {
        expect(action.scope).toBe("service");
        expect(action.missingKeys).toContain("CLOUDFLARE_ACCOUNT_ID");
        expect(new URL(action.href).searchParams.get("to")).toMatch(/^\/:account\//);
      }
    }
  });

  test("DNS uses explicit zone identity and never derives it from a hostname", () => {
    const input = fixture();
    let dns = resource({ resources: resolveExternalResources({ input }), kind: "dns" });
    expect(dns.actions[0]?.href).toContain(`/${input.cloudflare.zoneId}/dns/records`);
    delete input.cloudflare.zoneId;
    dns = resource({ resources: resolveExternalResources({ input }), kind: "dns" });
    expect(dns.actions[0]?.href).toContain(`/${input.cloudflare.metadata.zoneName}/dns/records`);
    delete input.cloudflare.metadata.zoneName;
    dns = resource({ resources: resolveExternalResources({ input }), kind: "dns" });
    expect(dns.actions[0]).toMatchObject({ scope: "service", missingKeys: ["CLOUDFLARE_ZONE_ID"] });
  });

  test("KV aliases merge only by namespace identity, preserving all bindings without mutating input", () => {
    const input = fixture();
    const id = "abcdef0123456789abcdef0123456789";
    input.cloudflare.metadata.namespaces = [
      { id, bindings: ["CACHE", "SESSION"] },
      { id: id.toUpperCase(), bindings: ["OAUTH", "CACHE"] },
      { bindings: ["UNIDENTIFIED_ONE"] },
      { bindings: ["UNIDENTIFIED_TWO"] },
    ];
    const before = JSON.stringify(input);
    const resources = resolveExternalResources({ input }).filter(({ kind }) => kind === "kv");
    expect(resources).toHaveLength(3);
    expect(resources[0]?.bindings).toEqual(["CACHE", "OAUTH", "SESSION"]);
    expect(resources[0]?.actions[0]?.href).toContain(`/workers/kv/namespaces/${id}`);
    expect(resources.slice(1).every(({ actions }) => actions[0]?.scope === "service")).toBe(true);
    expect(JSON.stringify(input)).toBe(before);
  });

  test("a Queue name is display identity, never a guessed console UUID", () => {
    const input = fixture();
    const queue = resource({ resources: resolveExternalResources({ input }), kind: "queue" });
    expect(queue.target.name).toBe(input.cloudflare.metadata.queues[0]?.name);
    expect(queue.actions[0]).toMatchObject({ href: `https://dash.cloudflare.com/${input.cloudflare.accountId}/workers/queues`, scope: "service", missingKeys: ["CLOUDFLARE_QUEUE_IDS"] });
  });

  test("a setup-resolved Queue ID opens the verified account-specific dashboard path", () => {
    const input = fixture();
    const id = "fedcba9876543210fedcba9876543210";
    input.cloudflare.metadata.queues = [{ id, accountId: input.cloudflare.accountId, name: "fork-jobs", bindings: ["JOBS"] }];
    const queue = resource({ resources: resolveExternalResources({ input }), kind: "queue" });
    expect(queue.target.name).toBe("fork-jobs");
    expect(queue.configurationKeys).toContain("CLOUDFLARE_QUEUE_IDS");
    expect(queue.id).toBe(`queue:${id}`);
    expect(queue.actions[0]).toMatchObject({ href: `https://dash.cloudflare.com/${input.cloudflare.accountId}/workers/queues/${id}`, scope: "resource", missingKeys: [] });
  });

  test.each(["../outside", "https://attacker.invalid", "a".repeat(32) + "\n", ""])("invalid setup Queue ID %j stays at the service entrance", (id) => {
    const input = fixture();
    input.cloudflare.metadata.queues = [{ id, accountId: input.cloudflare.accountId, name: "fork-jobs", bindings: ["JOBS"] }];
    expect(resource({ resources: resolveExternalResources({ input }), kind: "queue" }).actions[0]).toMatchObject({ scope: "service", missingKeys: ["CLOUDFLARE_QUEUE_IDS"] });
  });

  test("a Queue identity from another account cannot become a current account resource", () => {
    const input = fixture();
    input.cloudflare.metadata.queues = [{ id: "f".repeat(32), accountId: "b".repeat(32), name: "fork-jobs", bindings: ["JOBS"] }];
    expect(resource({ resources: resolveExternalResources({ input }), kind: "queue" }).actions[0]).toMatchObject({ scope: "service", missingKeys: ["CLOUDFLARE_QUEUE_IDS"] });
  });

  test.each(["default", "eu", "us", "fedramp"])("R2 jurisdiction %s resolves to its own dashboard bucket", (jurisdiction) => {
    const input = fixture();
    input.cloudflare.metadata.buckets = [{ name: "fork-media", jurisdiction, bindings: ["MEDIA"] }];
    const bucket = resource({ resources: resolveExternalResources({ input }), kind: "r2" });
    expect(bucket.actions[0]).toMatchObject({ scope: "resource", href: `https://dash.cloudflare.com/${input.cloudflare.accountId}/r2/${jurisdiction}/buckets/fork-media`, missingKeys: [] });
  });

  test.each(["unknown", "../../outside"])("unknown R2 jurisdiction %s falls back without rewriting the region", (jurisdiction) => {
    const input = fixture();
    input.cloudflare.metadata.buckets = [{ name: "fork-media", jurisdiction, bindings: ["MEDIA"] }];
    const bucket = resource({ resources: resolveExternalResources({ input }), kind: "r2" });
    expect(bucket.actions[0]).toMatchObject({ scope: "service", href: `https://dash.cloudflare.com/${input.cloudflare.accountId}/r2/overview` });
    expect(bucket.target.name).toBe("fork-media");
  });

  test.each(["../outside", "https://attacker.invalid", "with space", "valid-name\n", "x".repeat(257)])("invalid Cloudflare identifier %j cannot enter a precise path", (value) => {
    const input = fixture();
    input.cloudflare.metadata.workerName = value;
    input.cloudflare.metadata.databases = [{ id: value, bindings: ["DB"] }];
    input.cloudflare.metadata.namespaces = [{ id: value, bindings: ["KV"] }];
    input.cloudflare.metadata.buckets = [{ name: value, bindings: ["R2"] }];
    input.cloudflare.turnstileSiteKey = value;
    const resources = resolveExternalResources({ input });
    for (const kind of ["worker", "d1", "kv", "r2", "turnstile"] as const) {
      expect(resource({ resources, kind }).actions[0]?.scope).toBe("service");
    }
  });

  test("service relationships retain custom price keys without accepting arbitrary configuration names", () => {
    const input = fixture();
    input.stripe.priceKeys = ["STRIPE_PRICE_CUSTOM_2049_YEAR", "STRIPE_PRICE_CUSTOM_2049_YEAR", "STRIPE_PRICE_CUSTOM_MONTH", "ARBITRARY_SECRET", "STRIPE_PRICE_BAD\n"];
    const stripe = resource({ resources: resolveExternalResources({ input }), kind: "stripe" });
    expect(stripe.configurationKeys.filter((key) => key.startsWith("STRIPE_PRICE_"))).toEqual(["STRIPE_PRICE_CUSTOM_2049_YEAR", "STRIPE_PRICE_CUSTOM_MONTH"]);
    expect(stripe.configurationKeys).not.toContain("ARBITRARY_SECRET");
  });

  test.each(["sc-domain:fork.example", "https://fork.example/manuals/%E4%B8%AD/?a=1&b=2", "http://legacy.fork.example/docs/"])("Search Console preserves and encodes the complete explicit property %s", (property) => {
    const input = fixture();
    input.google.searchConsoleProperty = property;
    const action = resource({ resources: resolveExternalResources({ input }), kind: "searchConsole" }).actions[0];
    expect(action?.scope).toBe("resource");
    const url = new URL(action.href);
    expect(url.origin).toBe("https://search.google.com");
    expect(url.searchParams.get("resource_id")).toBe(property);
    expect([...url.searchParams.keys()]).toEqual(["resource_id"]);
  });

  test.each(["G-MEASUREMENT", "../escape", "123\n", "", "1".repeat(21)])("GA requires a numeric Property ID, rejecting %j", (value) => {
    const input = fixture();
    input.google.analyticsPropertyId = value;
    expect(resource({ resources: resolveExternalResources({ input }), kind: "analytics" }).actions[0]).toMatchObject({ scope: "service", missingKeys: ["GOOGLE_ANALYTICS_PROPERTY_ID"] });
  });

  test.each(["javascript:alert(1)", "//attacker.invalid/", "https://user:password@fork.example/", "sc-domain:https://fork.example", "https://fork.example/#fragment", "https://fork.example/\n"])("invalid Search Console property %j falls back", (value) => {
    const input = fixture();
    input.google.searchConsoleProperty = value;
    expect(resource({ resources: resolveExternalResources({ input }), kind: "searchConsole" }).actions[0]).toMatchObject({ scope: "service", href: "https://search.google.com/search-console", missingKeys: ["GOOGLE_SEARCH_CONSOLE_PROPERTY"] });
  });

  test.each(["owner/.", "owner/..", "owner/../other", "https://github.com/owner/repo", "owner/repo?tab=actions", "owner/repo\n"])("invalid explicit repository %j falls back without using the template repository", (value) => {
    const input = fixture();
    input.github.repository = value;
    expect(resource({ resources: resolveExternalResources({ input }), kind: "github" }).actions.every(({ scope, href }) => scope === "service" && href === "https://github.com")).toBe(true);
  });

  test("Google OAuth uses the explicit Cloud project and never an OAuth client identity", () => {
    const input = fixture();
    let oauth = resource({ resources: resolveExternalResources({ input }), kind: "googleOAuth" });
    expect(new URL(oauth.actions[0].href).searchParams.get("project")).toBe(input.google.projectId);
    input.google.projectId = "12345.apps.googleusercontent.com";
    oauth = resource({ resources: resolveExternalResources({ input }), kind: "googleOAuth" });
    expect(oauth.actions[0]).toMatchObject({ scope: "service", missingKeys: ["GOOGLE_CLOUD_PROJECT_ID"] });
  });

  test("every generated action stays on a fixed HTTPS platform origin", () => {
    const allowed = new Set(["https://dash.cloudflare.com", "https://dashboard.stripe.com", "https://analytics.google.com", "https://search.google.com", "https://console.cloud.google.com", "https://github.com"]);
    for (const { actions } of resolveExternalResources({ input: fixture() })) {
      for (const { href } of actions) {
        expect(allowed.has(new URL(href).origin)).toBe(true);
        expect(new URL(href).username).toBe("");
      }
    }
  });
});

describe("historical Stripe objects", () => {
  test.each([
    ["product", "prod_History", "products"], ["price", "price_History", "prices"],
    ["customer", "cus_History", "customers"], ["subscription", "sub_History", "subscriptions"],
    ["invoice", "in_History", "invoices"], ["paymentIntent", "pi_History", "payments"],
  ] satisfies [StripeObjectKind, string, string][])("%s uses the recorded account and test/live mode", (kind, id, path) => {
    for (const mode of ["test", "live"] as const) {
      const scope: ProviderScope = { provider: "stripe", accountId: "acct_Historical", mode };
      expect(buildStripeObjectLink({ scope, kind, id })).toEqual({ id: "overview", href: `https://dashboard.stripe.com/${scope.accountId}${mode === "test" ? "/test" : ""}/${path}/${id}`, scope: "resource", missingKeys: [] });
    }
  });

  test.each(["test", "live"] as const)("Checkout %s links to exact-ID search with honest service scope", (mode) => {
    const scope: ProviderScope = { provider: "stripe", accountId: "acct_History", mode };
    const id = `cs_${mode}_History123`;
    const link = buildStripeObjectLink({ scope, kind: "checkoutSession", id });
    expect(link?.scope).toBe("service");
    expect(new URL(link!.href).searchParams.get("query")).toBe(id);
    expect(new URL(link!.href).pathname).toBe(`/${scope.accountId}${mode === "test" ? "/test" : ""}/search`);
    expect(buildStripeObjectLink({ scope, kind: "checkoutSession", id: `cs_${mode === "test" ? "live" : "test"}_Mismatch` })).toBeNull();
  });

  test.each(["", "acct_bad/path", "acct_History\n", "https://attacker.invalid", "sk_test_Secret"])("invalid recorded account %j cannot borrow the current deployment", (accountId) => {
    const input = fixture();
    resolveExternalResources({ input });
    expect(buildStripeObjectLink({ scope: { provider: "stripe", accountId, mode: "live" }, kind: "invoice", id: "in_History" })).toBeNull();
  });

  test.each(["", "cus_WrongKind", "prod_History/../customers", "prod_History?query=x", "prod_History\n", "prod_" + "x".repeat(129)])("invalid object %j cannot become a link", (id) => {
    expect(buildStripeObjectLink({ scope: { provider: "stripe", accountId: "acct_History", mode: "live" }, kind: "product", id })).toBeNull();
  });

  test("unknown runtime provider, mode and kind fail closed", () => {
    // @ts-expect-error - Exercise malformed runtime input that the provider contract rejects.
    expect(buildStripeObjectLink({ scope: { provider: "other", accountId: "acct_History", mode: "live" }, kind: "customer", id: "cus_History" })).toBeNull();
    // @ts-expect-error - Exercise malformed runtime input that the mode contract rejects.
    expect(buildStripeObjectLink({ scope: { provider: "stripe", accountId: "acct_History", mode: "preview" }, kind: "customer", id: "cus_History" })).toBeNull();
    // @ts-expect-error - Exercise an undeclared runtime kind without asserting it is supported.
    expect(buildStripeObjectLink({ scope: { provider: "stripe", accountId: "acct_History", mode: "live" }, kind: "__proto__", id: "cus_History" })).toBeNull();
  });

  test("resolving another deployment cannot change a historical link", () => {
    const scope: ProviderScope = { provider: "stripe", accountId: "acct_OldProject", mode: "test" };
    const before = buildStripeObjectLink({ scope, kind: "subscription", id: "sub_Original" });
    const input = fixture();
    input.stripe = { accountId: "acct_NewProject", mode: "live", priceKeys: [] };
    resolveExternalResources({ input });
    expect(buildStripeObjectLink({ scope, kind: "subscription", id: "sub_Original" })).toEqual(before);
    expect(before?.href).toContain(`/${scope.accountId}/test/`);
  });
});

function resource({ resources, kind }: { resources: readonly ExternalResource[]; kind: ResourceKind }): ExternalResource {
  const found = resources.find((entry) => entry.kind === kind);
  if (!found) {
    throw new Error(`Missing fixture resource: ${kind}`);
  }
  return found;
}

function fixture(): ExternalResourceInput {
  return {
    cloudflare: {
      accountId: "0123456789abcdef0123456789abcdef",
      zoneId: "abcdef0123456789abcdef0123456789",
      turnstileSiteKey: "0x4AAAAForkedWidget",
      metadata: {
        workerName: "orchard-service", zoneName: "fork.example",
        databases: [{ id: "12345678-1234-4321-8888-123456789abc", name: "orchard-db", bindings: ["CUSTOM_DB"] }],
        namespaces: [{ id: "abcdef0123456789abcdef0123456789", bindings: ["CUSTOM_KV"] }],
        buckets: [{ name: "orchard-media", bindings: ["CUSTOM_R2"] }],
        queues: [{ name: "orchard-scheduler", bindings: ["CUSTOM_QUEUE"] }],
        images: true, email: true,
      },
    },
    stripe: { accountId: "acct_CurrentProject", mode: "test", priceKeys: [] },
    google: { projectId: "orchard-project", analyticsPropertyId: "123456789", searchConsoleProperty: "sc-domain:fork.example" },
    github: { repository: "orchard-team/service.repo" },
  };
}
