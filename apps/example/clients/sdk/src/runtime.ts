// Generated copy of packages/tooling/src/codegen/api-clients/sdk-runtime.ts.template.
import { createClient, type Client } from "./generated/client/index.js";

export interface Problem {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  code?: string;
  [key: string]: unknown;
}

export interface ApiProblemError extends Error {
  problem: Problem;
  status: number;
  response: Response;
}

export interface ApiClientOptions {
  baseUrl: string;
  token?: string | (() => string | undefined | Promise<string | undefined>);
  timeoutMs?: number;
  fetch?: typeof globalThis.fetch;
}

export function createApiClient(options: ApiClientOptions): Client {
  const endpoint = normalizeEndpoint(options.baseUrl);
  const timeoutMs = options.timeoutMs ?? 30_000;
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    throw new Error("timeoutMs must be a positive number.");
  }
  const transport = options.fetch ?? globalThis.fetch;
  const client = createClient({
    baseUrl: endpoint,
    auth: options.token,
    fetch: async (input, init) => {
      const request = new Request(input, init);
      if (new URL(request.url).origin !== endpoint) {
        throw new Error("Refusing to send credentials to a different endpoint.");
      }
      // Workers support manual redirects; reject them before credentials can be forwarded.
      const response = await transport(new Request(request, {
        redirect: "manual",
        signal: AbortSignal.any([request.signal, AbortSignal.timeout(timeoutMs)]),
      }));
      if (response.type === "opaqueredirect" || (response.status >= 300 && response.status < 400)) {
        throw new Error("API redirects are not supported.");
      }
      return response;
    },
  });
  client.interceptors.error.use((error, response, _request, requestOptions) => {
    if (!response || !requestOptions.throwOnError) {
      return error;
    }
    const problem: Problem = typeof error === "object" && error !== null
      ? error as Problem
      : { title: response.statusText, detail: String(error) };
    return Object.assign(new Error(problem.detail ?? problem.title ?? `HTTP ${response.status}`), {
      name: "ApiProblemError", problem, status: response.status, response,
    }) satisfies ApiProblemError;
  });
  return client;
}

export function normalizeEndpoint(value: string): string {
  const url = new URL(value);
  const loopback = ["127.0.0.1", "[::1]", "localhost"].includes(url.hostname);
  if ((url.protocol !== "https:" && !(url.protocol === "http:" && loopback)) ||
      url.username || url.password || url.search || url.hash || url.pathname !== "/") {
    throw new Error("Endpoint must be an HTTPS origin (HTTP is allowed only on loopback).");
  }
  return url.origin;
}

export function isApiProblemError(error: unknown): error is ApiProblemError {
  return error instanceof Error && error.name === "ApiProblemError" && "problem" in error;
}
