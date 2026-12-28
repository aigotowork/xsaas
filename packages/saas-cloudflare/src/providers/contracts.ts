export interface CloudflareApiMessage {
  code: number;
  message: string;
}

export interface CloudflareApiResponse<Result> {
  errors: CloudflareApiMessage[];
  messages: CloudflareApiMessage[];
  result: Result;
  result_info?: {
    count: number;
    page: number;
    per_page: number;
    total_count: number;
    total_pages: number;
  };
  success: boolean;
}

export interface CloudflareApiRequestOptions<Body = unknown> {
  body?: Body;
  method?: "DELETE" | "GET" | "PATCH" | "POST" | "PUT";
  path: string;
  query?: Record<string, boolean | number | string | undefined>;
}

/** HTTP failures and success:false envelopes reject with a CloudflareApiError. */
export interface CloudflareApiClient {
  paginate<Item>(options: CloudflareApiRequestOptions): AsyncGenerator<Item>;
  request<Result, Body = unknown>(options: CloudflareApiRequestOptions<Body>): Promise<CloudflareApiResponse<Result>>;
}

export interface CloudflareApiClientOptions {
  apiToken: string;
  baseUrl?: string;
  fetcher: typeof fetch;
}

export interface CloudflareApiError extends Error {
  errors: CloudflareApiMessage[];
  messages: CloudflareApiMessage[];
  response?: CloudflareApiResponse<unknown>;
  status: number;
}

/** Settled scalar values only: never share an in-flight KV/fetch promise across requests. */
export interface CloudflareZoneLookupState {
  zoneId: string | null;
  failedAt: number | null;
}

export interface CloudflareZoneCache {
  read(): Promise<string | null>;
  write(input: { zoneId: string; expirationTtl: number }): Promise<void>;
}

export interface CloudflareZonePurgeDependencies {
  /** Null when no API credential is configured. */
  client: CloudflareApiClient | null;
  accountId: string;
  configuredZoneId: string;
  siteDomain: string;
  zoneCache: CloudflareZoneCache | null;
  lookupState: CloudflareZoneLookupState;
  now(): number;
}

/** Trusted zone administration; tag/prefix/full purges throw on provider failure. */
export interface CloudflareZonePurge {
  resolveZoneId(): Promise<string | null>;
  getConfig(): Promise<{ zoneId: string } | null>;
  isConfigured(): Promise<boolean>;
  purgeEverything(input: { zoneId: string }): Promise<{ purgeId: string | null }>;
  purgeTags(input: { zoneId: string; tags: string[] }): Promise<void>;
  purgePrefixes(input: { zoneId: string; prefixes: string[] }): Promise<void>;
}
