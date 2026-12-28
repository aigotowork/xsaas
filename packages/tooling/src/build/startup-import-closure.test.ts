import { globSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { resolveApplicationContext } from "../application/context.mjs";

import { describe, expect, test } from "vitest";

import { collectStaticImportClosure } from "./startup-import-closure";

const application = resolveApplicationContext();
const REPO_ROOT = application.repoRoot;

interface StartupEntry {
  /** Repo-relative module the Worker evaluates before it can serve anything. */
  entry: string;
  /** Every source module that entry reaches by static import, itself included. */
  closure: readonly string[];
}

// The exact startup graph of each entry, declared rather than measured: adding a line here is how a
// change says "yes, every cold isolate should now evaluate this". See
// `docs/runtime/worker-hot-path-and-bundle-size.md` for what each budget costs.
const IDENTITY_INPUT_CLOSURE = [
  "apps/starter/config/constants.ts",
  "apps/starter/config/site.ts",
  "apps/starter/package.json",
  "packages/saas-server/src/contracts/policy.ts",
  "packages/saas-server/src/modules/configuration/policy/site-origin.ts",
  "packages/saas-server/src/modules/oauth/policy/oauth.ts",
  "apps/starter/config/i18n/config.ts",
  "packages/i18n/src/config.ts",
] as const;

const STARTUP_ENTRIES: readonly StartupEntry[] = [
  {
    entry: "apps/starter/host/worker-entrypoint.ts",
    closure: [
      "packages/saas-vinext/src/worker.ts",
      ...IDENTITY_INPUT_CLOSURE,
      "apps/starter/host/worker-entrypoint.ts",

      // One import-free build boolean also protects stored HTML responses on preview deployments.
      "apps/starter/config/seo.ts",
      // Import-free string constants: the entry stamps the edge cache policy and purge tag onto
      // the two metadata routes vinext hands back uncacheable, which it cannot do from behind an
      // `import()`. `cache-tags.ts` holds the tag names `src/utils/cache.ts` re-exports.
      "packages/saas-server/src/runtime/policy/cache/cache-control.ts",
      "packages/saas-server/src/runtime/policy/cache/cache-tags.ts",
      // The debug header the entry stamps, in its own leaf so `scripts/measure-ttfb.mjs` can import
      // it as plain Node; `cache-control.ts` re-exports it.
      "packages/saas-server/src/runtime/policy/cache/edge-html-cache.ts",

      // The one URL-only rule the proxy used to own: the disabled-i18n prefix collapse. It runs on
      // every request, so it cannot sit behind an `import()`.

      "packages/i18n/src/locale-prefix.ts",
      "packages/i18n/src/routing/localized-paths.ts",
      // Two string constants and their catalog. The entry builds the internal endpoints' bearer
      // challenge and RFC 9728 document itself — it cannot do that from behind an `import()`,
      // because both are stamped on responses the provider has already produced.
      "packages/saas-server/src/runtime/operation/admin-scopes.ts",
      "packages/saas-server/src/runtime/operation/scopes.ts",
      // The cheap prefilter that decides whether to `import()` the edge HTML cache at all. Its own
      // module so the real gate calls it too, which is what keeps the prefilter a superset.
      "packages/saas-cloudflare/src/edge/edge-html-cache-prefilter.ts",
      // The prefilter's pure public entry exports only that predicate, with no cache/purge graph.
      "packages/saas-cloudflare/src/edge/prefilter/index.ts",
      // Handler-free provider values; the per-leaf closure assertions below keep auth/DB lazy.
      "packages/saas-server/src/composition/identity/oauth-options.ts",
      // Import-free: the prefix collapse lets a default-locale card URL pass.
      "packages/saas-server/src/modules/seo/og/og-paths.ts",
      // The public routing entry exports only the same pure pathname predicate.
      "packages/saas-server/src/modules/seo/og/routing/index.ts",
      "packages/saas-server/src/modules/api-keys/format.ts",
      "packages/saas-cloudflare/src/runtime/cf-context-fields.ts",
      // Same-origin CMS URL predicate only; its entire dependency closure is pinned below.
      "packages/saas-server/src/modules/cms/media/image-source.ts",
      // Every handler registers the KV data cache. It imports only two Vinext shims that the built
      // startup chunk already holds; the adapter itself stays behind an `import()`.
      "packages/saas-cloudflare/src/runtime/data-cache-scope.ts",
      // The import-free hash that bounds a long CMS cache tag in `cache-tags.ts`.
      "packages/saas-server/src/runtime/utils/hash.ts",
      // Import-free lazy memoization of inert API/MCP transport graphs; no request I/O is retained.
      "packages/saas-server/src/runtime/utils/lazy-value.ts",
      "packages/saas-server/src/runtime/utils/random-token.ts",
      "packages/saas-server/src/runtime/utils/http/request-protocol.ts",
      // Import-free baseline security headers stamped at the outer response boundary of every request.
      "packages/saas-cloudflare/src/runtime/security-headers.ts",
      // The one span helper. It imports only `cloudflare:workers`, which the runtime provides.
      "packages/saas-cloudflare/src/runtime/trace.ts",
      // Correlation uses scalar ALS and the already present random-token leaf; no schema or service graph.
      "packages/saas-cloudflare/src/observability/invocation.ts",
      "packages/saas-cloudflare/src/observability/navigation.ts",
      "packages/saas-server/src/runtime/policy/invocation.ts",
      "packages/saas-server/src/runtime/utils/http/trusted-client-ip.ts",
    ],
  },
  {
    entry: "apps/starter/host/src/proxy.ts",
    closure: [
      "apps/starter/config/i18n/config.ts",
      "packages/i18n/src/config.ts",
      "apps/starter/host/src/proxy.ts",

      // The locale route itself: the pure decision and the resolver and prefix rule behind it. All
      // of it runs on every localized request.

      "packages/i18n/src/locale-prefix.ts",
      "packages/i18n/src/localized-pathname.ts",
      "packages/i18n/src/routing/localized-paths.ts",
      "packages/i18n/src/routing/middleware.ts",
      "packages/i18n/src/routing/resolve-locale.ts",
      // Import-free: the decision serves a default-locale card URL in place.
      "packages/saas-server/src/modules/seo/og/og-paths.ts",
      // The pure public entry keeps routing callers off the renderer and application graph.
      "packages/saas-server/src/modules/seo/og/routing/index.ts",
    ],
  },
  // Vinext registers these two as static imports in the entry's route table — the one exception to
  // metadata routes costing upload only.
  {
    entry: "apps/starter/host/src/app/sitemap.ts",
    closure: ["apps/starter/host/src/app/sitemap.ts"],
  },
  {
    entry: "apps/starter/host/src/app/robots.ts",
    closure: [
      ...IDENTITY_INPUT_CLOSURE,
      "apps/starter/host/src/app/robots.ts",
      "apps/starter/config/seo.ts",

      // Protected routes live under `app/[locale]`, so robots.txt needs one rule per served locale
      // and reaches the canonical prefix helper. Both modules are already on the proxy's closure,
      // so this entry adds nothing to a cold isolate.
      "packages/i18n/src/localized-pathname.ts",
    ],
  },
];

interface ForbiddenSpecifier {
  /** Repo-relative path prefix (trailing slash) or exact file, matched against the closure. */
  specifier: string | RegExp;
  /** What a cold isolate would evaluate if this ever joined the graph. */
  cost: string;
  /** Exact pure leaves with an independently pinned dependency closure below. */
  except?: readonly string[];
}

const STARTUP_VALUE_ENTRIES = [
  {
    entry: "packages/saas-server/src/composition/identity/oauth-options.ts",
    closure: [
      ...IDENTITY_INPUT_CLOSURE,
      "packages/saas-server/src/composition/identity/oauth-options.ts",
       "packages/saas-server/src/runtime/operation/scopes.ts",
    ],
    packages: ["server-only"],
  },
  {
    entry: "packages/saas-server/src/modules/cms/media/image-source.ts",
    closure: [
      ...IDENTITY_INPUT_CLOSURE,
      "packages/saas-server/src/modules/cms/media/image-source.ts",
    ],
    packages: [],
  },
] as const;

// Defense in depth behind the allowlists: the specific tails this codebase has already paid for
// once. Pasting a new closure in above without thinking still trips these.
const FORBIDDEN_MODULES: readonly ForbiddenSpecifier[] = [
  { specifier: "packages/saas-server/src/composition/", cost: "the request composition, repositories and authentication graph", except: ["packages/saas-server/src/composition/identity/oauth-options.ts"] },
  { specifier: "packages/saas-server/src/runtime/http/", cost: "the Hono app, every router, and the services behind them" },
  { specifier: "packages/saas-server/src/contracts/", cost: "the operation contract and schema graph", except: ["packages/saas-server/src/contracts/policy.ts"] },
  { specifier: "packages/saas-server/src/runtime/mcp/", cost: "the MCP SDK, which builds its protocol schema set at import time" },
  { specifier: "packages/saas-server/src/runtime/storage/", cost: "the whole Drizzle schema" },
  { specifier: /packages\/saas-server\/src\/modules\/[^/]+\/storage\//, cost: "the repositories and database adapters" },
  { specifier: "packages/saas-server/src/modules/cms/", cost: "the CMS service graph", except: ["packages/saas-server/src/modules/cms/media/image-source.ts"] },
  { specifier: "packages/saas-server/src/modules/oauth/edge/", cost: "the KV rate-limiter chain" },
  { specifier: "packages/saas-server/src/modules/scheduler/", cost: "the scheduler job graph" },
  { specifier: "apps/starter/messages/", cost: "a ~66 KiB message catalog per locale" },
  { specifier: "apps/starter/host/src/app/build-sitemap.ts", cost: "the CMS repositories and the Drizzle schema" },
  { specifier: "packages/saas-server/src/modules/billing/stripe.ts", cost: "the Stripe billing client" },
  { specifier: "packages/saas-vinext/src/utils/auth.ts", cost: "the session/D1 layer" },
  { specifier: "packages/saas-server/src/modules/email/outbound/templates.tsx", cost: "the string renderer and every transactional template" },
];

const FORBIDDEN_PACKAGES: readonly ForbiddenSpecifier[] = [
  { specifier: "@modelcontextprotocol/server", cost: "the MCP protocol schema set" },
  { specifier: "agents", cost: "the MCP agent runtime" },
  { specifier: "drizzle-orm", cost: "the query builder" },
  { specifier: "better-auth", cost: "the authentication runtime" },
  { specifier: "hono", cost: "the API framework" },
  { specifier: "@orpc/openapi", cost: "the build-time OpenAPI generator" },
  { specifier: "@orpc/zod", cost: "the build-time schema converter" },
  { specifier: "stripe", cost: "the Stripe SDK" },
  { specifier: "ua-parser-js", cost: "the user-agent parser tables" },
];

function matchesSpecifier({ candidate, specifier }: { candidate: string; specifier: string | RegExp }): boolean {
  if (specifier instanceof RegExp) {
    return specifier.test(candidate);
  }
  return (
    candidate === specifier ||
    candidate.startsWith(specifier.endsWith("/") ? specifier : `${specifier}/`)
  );
}

function findForbidden({
  candidates,
  forbidden,
}: {
  candidates: ReadonlySet<string>;
  forbidden: readonly ForbiddenSpecifier[];
}): string[] {
  return [...candidates].flatMap((candidate) =>
    forbidden
      .filter((rule) => matchesSpecifier({ candidate, specifier: rule.specifier }) && !rule.except?.includes(candidate))
      .map((rule) => `${candidate} — pulls in ${rule.cost}`)
  );
}

// This is the guard the doc's "walk the closure" procedure never had: every `await import()` on a
// startup path is load-bearing, and nothing else notices when one turns back into a static import.
describe.each(STARTUP_ENTRIES)("startup import closure of $entry", ({ entry, closure }) => {
  const { modules, packages } = collectStaticImportClosure({ entries: [entry], repoRoot: REPO_ROOT, application });

  test("reaches exactly the modules declared for it", () => {
    expect([...modules].sort()).toEqual([...closure].sort());
  });

  test("reaches no module that must stay behind an import()", () => {
    expect(findForbidden({ candidates: modules, forbidden: FORBIDDEN_MODULES })).toEqual([]);
  });

  test("reaches no package that must stay behind an import()", () => {
    expect(findForbidden({ candidates: packages, forbidden: FORBIDDEN_PACKAGES })).toEqual([]);
  });
});

describe.each(STARTUP_VALUE_ENTRIES)("lightweight startup values in $entry", ({ entry, closure, packages }) => {
  test("reach only their declared constants and scope catalog", () => {
    const actual = collectStaticImportClosure({ entries: [entry], repoRoot: REPO_ROOT, application });
    expect([...actual.modules].sort()).toEqual([...closure].sort());
    expect([...actual.packages].sort()).toEqual([...packages].sort());
  });
});

test("pure startup leaf exceptions do not admit sibling services, auth or database adapters", () => {
  expect(findForbidden({
    candidates: new Set([
      ...STARTUP_VALUE_ENTRIES.map(({ entry }) => entry),
      "packages/saas-server/src/composition/identity/session.ts", "packages/saas-server/src/modules/cms/media/service.ts",
      "packages/saas-server/src/runtime/storage/schema.ts", "packages/saas-server/src/modules/cms/storage/client.ts",
      "packages/saas-server/src/contracts/invocation-diagnostic.ts",
    ]),
    forbidden: FORBIDDEN_MODULES,
  })).toEqual([
    "packages/saas-server/src/composition/identity/session.ts — pulls in the request composition, repositories and authentication graph",
    "packages/saas-server/src/modules/cms/media/service.ts — pulls in the CMS service graph",
    "packages/saas-server/src/runtime/storage/schema.ts — pulls in the whole Drizzle schema",
    "packages/saas-server/src/modules/cms/storage/client.ts — pulls in the repositories and database adapters",
    "packages/saas-server/src/modules/cms/storage/client.ts — pulls in the CMS service graph",
    "packages/saas-server/src/contracts/invocation-diagnostic.ts — pulls in the operation contract and schema graph",
  ]);
  expect(findForbidden({ candidates: new Set(["better-auth/minimal", "drizzle-orm/d1"]), forbidden: FORBIDDEN_PACKAGES })).toEqual([
    "better-auth/minimal — pulls in the authentication runtime",
    "drizzle-orm/d1 — pulls in the query builder",
  ]);
});

// Vinext reads image metadata at startup, so the route's readers must remain lazy too.
describe.each(globSync("src/app/**/opengraph-image.tsx", { cwd: application.hostRoot }).map((file) => join(application.hostRoot, file)))("metadata import closure of %s", (entry) => {
  const { modules, packages } = collectStaticImportClosure({ entries: [entry], repoRoot: REPO_ROOT, application });

  test("reaches no module that must stay behind an import()", () => {
    expect(findForbidden({ candidates: modules, forbidden: FORBIDDEN_MODULES })).toEqual([]);
  });

  test("reaches no package that must stay behind an import()", () => {
    expect(findForbidden({ candidates: packages, forbidden: FORBIDDEN_PACKAGES })).toEqual([]);
  });
});

// The positive control the assertions above cannot give themselves: they only prove absence, which
// is also what a walker that silently parses nothing would report.
describe("collectStaticImportClosure", () => {
  const fixtureRoot = mkdtempSync(join(tmpdir(), "startup-closure-"));

  function writeFixture(path: string, source: string): void {
    const target = join(fixtureRoot, path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, source);
  }

  writeFixture("apps/fixture/package.json", JSON.stringify({ xsaas: { id: "fixture" } }));
  mkdirSync(join(fixtureRoot, "packages"));
  const fixtureApplication = resolveApplicationContext({ app: "fixture", root: fixtureRoot });

  writeFixture(
    "entry.ts",
    [
      `import "./side-effect";`,
      `import type { Erased } from "./type-only";`,
      `import { value } from "./static-dep";`,
      `export { reexported } from "./reexport";`,
      `import bare from "some-package";`,
      `export const load = async () => (await import("./dynamic")).lazy;`,
      `export const used = [value, bare, load] as unknown as Erased;`,
    ].join("\n")
  );
  writeFixture("side-effect.ts", "globalThis.touched = true;");
  writeFixture("type-only.ts", "export interface Erased { a: string }");
  writeFixture("static-dep.ts", `export { value } from "@xsaas/app/aliased.ts";`);
  writeFixture("apps/fixture/aliased.ts", "export const value = 1;");
  writeFixture("reexport/index.ts", "export const reexported = 2;");
  writeFixture("dynamic.ts", "export const lazy = 3;");

  const { modules, packages } = collectStaticImportClosure({
    entries: ["entry.ts"],
    repoRoot: fixtureRoot, application: fixtureApplication,
  });

  test("follows side-effect, named, re-exported, and application-projected static imports", () => {
    expect([...modules].sort()).toEqual([
      "apps/fixture/aliased.ts", "entry.ts", "reexport/index.ts", "side-effect.ts", "static-dep.ts",
    ]);
  });

  test("skips import() and erased type-only imports, and does not walk into packages", () => {
    expect([...packages]).toEqual(["some-package"]);
  });

  test("throws rather than silently skipping a relative import it cannot resolve", () => {
    writeFixture("broken.ts", `import { gone } from "./missing";`);

    expect(() =>
      collectStaticImportClosure({ entries: ["broken.ts"], repoRoot: fixtureRoot })
    ).toThrow(/Unresolvable static import/);
  });
});
