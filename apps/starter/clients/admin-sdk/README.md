# @xsaas/admin-sdk

Standalone typed fetch SDK generated from this product's OpenAPI document. Requires Node 22.18+ or a browser with Fetch, AbortSignal.any and AbortSignal.timeout.

```sh
pnpm add @xsaas/admin-sdk
```

```ts
import { createApiClient, adminGetMailDiagnostics, isApiProblemError } from "@xsaas/admin-sdk";

const client = createApiClient({
  baseUrl: "https://api.example.com", // origin; generated paths include the API prefix
  token: () => process.env.API_TOKEN,
  timeoutMs: 30_000,
});

try {
  const result = await adminGetMailDiagnostics({ client, throwOnError: true });
  console.log(result.data);
} catch (error) {
  if (isApiProblemError(error)) {
    console.error(error.status, error.problem.code, error.problem.detail);
  }
  throw error;
}
```

Every operation, parameter, body and result type comes from OpenAPI. Use an operation's `Data`, `Response`, and `Error` exports for integration types. Operations with path/query/body inputs accept those objects as named options alongside `client`; TypeScript checks their required fields and types. The generated functions return `{data, request, response}` on success. By default they return typed `{error, request, response}` on failure; `throwOnError: true` throws `ApiProblemError`, retaining the service's complete RFC 9457 problem document, status and Response (including rate-limit headers). Network failures throw normal errors in throw mode. No schema validation library is required by consumers.

Supply decoded path/query values; generated serializers encode them. Optional and null values retain their schema meaning. Per-call `signal` supports cancellation. The configured timeout also applies; aborting a write does not establish that the server cancelled it. The SDK does not retry requests automatically.

The SDK has no CLI/profile dependency and stores no credentials. Generated operation security selects whether to read and send the configured token; anonymous operations omit it. Browser code should use short-lived access tokens supplied by its own authorization flow. Never bundle refresh tokens or private API keys into public browser assets. A token callback can rotate access credentials between requests. The configured client refuses cross-origin overrides and redirects when attaching credentials.

The package ships only its own OpenAPI surface. To use locally, run `pnpm build:clients` in the source repository, then `pnpm --dir dist/xsaas-admin-sdk pack --pack-destination /tmp`. The release directory contains compiled JavaScript, declarations, its package manifest, OpenAPI document and README. Install the emitted tarball in an independent consumer with `pnpm add /tmp/<emitted-package>.tgz`. No repository or Worker imports are needed at runtime.
