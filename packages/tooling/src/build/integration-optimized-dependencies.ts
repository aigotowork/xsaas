// Pre-bundled for the integration tests. The Workers test pool otherwise sends a package to
// `workerd` one module at a time, again for every test file. List every subpath the app imports:
// an unlisted one loads a second copy of the package, so `instanceof` across the copies fails.
// Keep `hono` out: `hono-openapi` imports its subpaths, which this list cannot cover.
export const INTEGRATION_OPTIMIZED_DEPENDENCIES = [
  "@better-auth/core/context",
  "@better-auth/drizzle-adapter/relations-v2",
  "@better-auth/passkey",
  "@better-auth/passkey/client",
  "@better-auth/stripe",
  "@oslojs/encoding",
  "better-auth",
  "better-auth/api",
  "better-auth/cookies",
  "better-auth/crypto",
  "better-auth/minimal",
  "better-auth/plugins/generic-oauth",
  "better-auth/react",
  "drizzle-orm",
  "drizzle-orm/d1",
  "drizzle-orm/sqlite-core",
  "rehype-parse",
  "rehype-remark",
  "remark-gfm",
  "remark-stringify",
  "stripe",
  "unified",
  "use-intl/core",
  "use-intl/react",
  "zod",
];
