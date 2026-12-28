/** @aiPurpose Own Cloudflare HTTP envelopes, bounded pagination and safe failure diagnostics. */
import { diagnoseAdministratorFailure } from "../admin-diagnostics.ts";
import type { SetupSqlQuery } from "../contracts.ts";
import { setupFinding, type SetupFinding } from "../report.ts";

const API_ORIGIN = "https://api.cloudflare.com/client/v4";

const REQUEST_TIMEOUT_MS = 15_000;

const MAX_PAGES = 1_000;

export const PAGE_SIZE = 100;

/** @aiPurpose Create the bounded authenticated Cloudflare request function.
 * @aiUsage Keep the token private; failures expose safe status, codes and diagnostic classification.
 */
export function createClient(token: string): Client {
  return async function request<T>({ path, method = "GET", body, jurisdiction }: RequestInput): Promise<Envelope<T>> {
    let response: Response;
    let envelope: Envelope<T>;
    try {
      response = await fetch(`${API_ORIGIN}${path}`, {
        method,
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...(jurisdiction ? { "cf-r2-jurisdiction": jurisdiction } : {}) },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        redirect: "error",
      });
    } catch {
      throw Object.assign(new Error("cloudflare-api"), { status: 0, codes: [] });
    }
    try {
      envelope = await response.json() as Envelope<T>;
    } catch {
      throw Object.assign(new Error("cloudflare-api"), { status: response.status, codes: [], administratorCode: response.ok ? "result-shape" : diagnoseAdministratorFailure({ status: response.status }) });
    }
    if (!response.ok || envelope.success !== true) {
      const codes = Array.isArray(envelope.errors) ? envelope.errors.flatMap((error) => typeof error.code === "number" ? [error.code] : []) : [];
      // Read provider text only to classify D1 failures; never retain it on the thrown error.
      const message = Array.isArray(envelope.errors) ? envelope.errors.flatMap((error) => typeof error.message === "string" ? [error.message] : []).join(" ") : "";
      const administratorCode = diagnoseAdministratorFailure({ status: response.status, codes, message });
      throw Object.assign(new Error("cloudflare-api"), { status: response.status, codes, administratorCode });
    }
    return envelope;
  };
}

/** @aiPurpose Collect Cloudflare resources across bounded page or cursor pagination.
 * @aiUsage Use the product page size/jurisdiction; repeated cursors and malformed pages throw.
 */
export async function listResources<T>({ client, path, buckets = false, pageSize = PAGE_SIZE, jurisdiction }: ListInput): Promise<T[]> {
  const values: T[] = [];
  let cursor: string | undefined;
  for (let page = 1; page <= MAX_PAGES; page++) {
    const query = new URLSearchParams({ per_page: String(pageSize) });
    if (!buckets) {
      query.set("page", String(page));
    }
    if (cursor) {
      query.set("cursor", cursor);
    }
    const envelope = await client<T[] | { buckets: T[]; cursor?: string }>({ path: `${path}?${query}`, jurisdiction });
    const { items, cursor: nextCursor } = readResourcePage(envelope);
    values.push(...items);
    if (nextCursor && nextCursor === cursor) {
      throw new Error("repeated-pagination-cursor");
    }
    if (nextCursor) {
      cursor = nextCursor;
      continue;
    }
    if (isLastResourcePage({ envelope, page, pageSize, buckets, count: items.length })) {
      return values;
    }
  }
  throw new Error("pagination-limit");
}

function readResourcePage<T>(envelope: Envelope<T[] | { buckets: T[]; cursor?: string }>): { items: T[]; cursor?: string } {
  const result = envelope.result;
  const items = Array.isArray(result) ? result : result?.buckets;
  if (!Array.isArray(items)) {
    throw new Error("invalid-list-response");
  }
  const cursor = envelope.result_info?.cursor ?? (!Array.isArray(result) ? result.cursor : undefined);
  return { items, cursor };
}

function isLastResourcePage({ envelope, page, pageSize, buckets, count }: { envelope: Envelope<unknown>; page: number; pageSize: number; buckets: boolean; count: number }): boolean {
  if (buckets) {
    return true;
  }
  const info = envelope.result_info;
  if (info?.total_pages !== undefined) {
    return page >= info.total_pages;
  }
  return count < (info?.per_page ?? pageSize);
}

/** @aiPurpose Recognize the safe Cloudflare request failure shape.
 * @aiUsage Narrow before reading HTTP status or provider codes.
 */
export function isApiFailure(error: unknown): error is Error & { status: number; codes: number[] } {
  return error instanceof Error && error.message === "cloudflare-api" && "status" in error && "codes" in error;
}

/** @aiPurpose Map a Cloudflare failure into a safe manual finding.
 * @aiUsage Supply the product and required permission without raw provider response text.
 */
export function blockerFinding({ product, error, permission }: { product: string; error: unknown; permission: string }): SetupFinding {
  const failure = isApiFailure(error) ? error : undefined;
  return setupFinding({ code: "cloudflare.blocked", kind: "manual", args: {
    product, permission, reason: failure ? "provider" : "unverified", status: failure?.status ?? 0, codes: failure?.codes.join(", ") ?? "",
  } });
}

/** @aiPurpose Describe safe Cloudflare failure and recovery guidance.
 * @aiUsage Use for both inspection and apply; failed writes still require reinspection.
 */
export function describeBlocker({ product, error, permission }: { product: string; error: unknown; permission: string }): string {
  if (!isApiFailure(error)) {
    return `${product} could not be verified safely. Check for duplicate project resources or an unexpected API response, then rerun setup; no unverified resource will be created.`;
  }
  const details = `HTTP ${error.status}${error.codes.length ? `, codes ${error.codes.join(", ")}` : ""}`;
  if (error.status === 401 || error.status === 403 || error.codes.some((code) => code === 10000 || code === 9109)) {
    return `${product} is blocked by Cloudflare authentication/permissions (${details}). Grant ${permission} to the selected account/zone at https://dash.cloudflare.com/profile/api-tokens or use an authorized login, then retry.`;
  }
  if (error.status === 0) {
    return `${product}: Cloudflare request failed or timed out. Verify connectivity and rerun inspection before retrying; a failed write response may already have created the resource.`;
  }
  return `${product} is blocked by Cloudflare (${details}). Check product enablement and ${permission} at https://dash.cloudflare.com/; review any plan requirements manually, then rerun inspection.`;
}

interface RequestInput { path: string; method?: "GET" | "POST" | "PUT"; body?: Record<string, unknown> | SetupSqlQuery[]; jurisdiction?: string }

export interface Client { <T = unknown>(input: RequestInput): Promise<Envelope<T>> }

interface Envelope<T> {
  success: boolean;
  result: T;
  errors?: { code?: number; message?: string }[];
  result_info?: { total_pages?: number; per_page?: number; cursor?: string };
}

interface ListInput { client: Client; path: string; buckets?: boolean; pageSize?: number; jurisdiction?: string }
