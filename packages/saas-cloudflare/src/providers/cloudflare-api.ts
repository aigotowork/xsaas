import "server-only";

import type { CloudflareApiClient, CloudflareApiClientOptions, CloudflareApiError, CloudflareApiMessage, CloudflareApiRequestOptions, CloudflareApiResponse } from "./contracts";

const DEFAULT_CLOUDFLARE_API_BASE_URL = "https://api.cloudflare.com/client/v4";

function createCloudflareApiError({ errors, fallbackMessage, messages, response, status }: {
  errors?: CloudflareApiMessage[];
  fallbackMessage: string;
  messages?: CloudflareApiMessage[];
  response?: CloudflareApiResponse<unknown>;
  status: number;
}): CloudflareApiError {
  return Object.assign(new Error(getCloudflareApiErrorMessage({ errors, fallbackMessage })), {
    name: "CloudflareApiError",
    errors: errors ?? [],
    messages: messages ?? [],
    response,
    status,
  });
}

function getCloudflareApiErrorMessage({
  errors,
  fallbackMessage,
}: {
  errors?: CloudflareApiMessage[];
  fallbackMessage: string;
}): string {
  if (errors?.length) {
    return errors
      .map((apiError) => `${apiError.code}: ${apiError.message}`)
      .join("; ");
  }

  return fallbackMessage;
}

function getApiUrl({
  baseUrl,
  path,
  query,
}: {
  baseUrl: string;
  path: string;
  query?: CloudflareApiRequestOptions["query"];
}): URL {
  const normalizedBaseUrl = baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`;
  const normalizedPath = path.startsWith("/") ? path.slice(1) : path;
  const url = new URL(normalizedPath, normalizedBaseUrl);

  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined) {
      url.searchParams.set(key, String(value));
    }
  }

  return url;
}

async function readCloudflareApiResponse<Result>({
  response,
}: {
  response: Response;
}): Promise<CloudflareApiResponse<Result>> {
  const contentType = response.headers.get("content-type") ?? "";

  if (!contentType.includes("application/json")) {
    throw createCloudflareApiError({
      fallbackMessage: `Cloudflare API returned ${response.status} ${response.statusText}.`,
      status: response.status,
    });
  }

  const envelope = await response.json() as CloudflareApiResponse<Result>;

  if (!response.ok || !envelope.success) {
    throw createCloudflareApiError({
      errors: envelope.errors,
      fallbackMessage: `Cloudflare API returned ${response.status} ${response.statusText}.`,
      messages: envelope.messages,
      response: envelope,
      status: response.status,
    });
  }

  return envelope;
}

export function isCloudflareApiError(error: unknown): error is CloudflareApiError {
  return error instanceof Error && error.name === "CloudflareApiError" &&
    "status" in error && typeof error.status === "number" &&
    "errors" in error && Array.isArray(error.errors) &&
    "messages" in error && Array.isArray(error.messages);
}

export function createCloudflareApiClient({
  apiToken,
  baseUrl = DEFAULT_CLOUDFLARE_API_BASE_URL,
  fetcher,
}: CloudflareApiClientOptions): CloudflareApiClient {
  const trimmedApiToken = apiToken.trim();

  if (!trimmedApiToken) {
    throw new Error("CLOUDFLARE_API_TOKEN is not configured.");
  }

  const request: CloudflareApiClient["request"] = async <Result, Body = unknown>({
    body,
    method = body === undefined ? "GET" : "POST",
    path,
    query,
  }: CloudflareApiRequestOptions<Body>) => {
    const headers = new Headers({
      authorization: `Bearer ${trimmedApiToken}`,
    });

    if (body !== undefined) {
      headers.set("content-type", "application/json");
    }

    const response = await fetcher(new Request(getApiUrl({
      baseUrl,
      path,
      query,
    }), {
      body: body === undefined ? undefined : JSON.stringify(body),
      headers,
      method,
    }));

    return readCloudflareApiResponse<Result>({
      response,
    });
  };

  const paginate = async function* <Item>(
    options: CloudflareApiRequestOptions,
  ): AsyncGenerator<Item> {
    let page = 1;

    while (true) {
      const response = await request<Item[]>({
        ...options,
        query: {
          ...options.query,
          page,
        },
      });

      yield* response.result;

      if (!response.result_info || page >= response.result_info.total_pages) {
        return;
      }

      page += 1;
    }
  };

  return {
    paginate,
    request,
  };
}

