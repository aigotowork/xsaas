import { afterEach, describe, expect, test, vi } from "vitest";
import { ZONE_PURGE_TAGS_PER_REQUEST } from "@xsaas/app/config/constants.ts";
import { createCloudflareApiClient } from "./cloudflare-api";
import { createCloudflareZonePurge } from "./zone-purge";
import type { CloudflareZonePurgeDependencies } from "./contracts";

vi.mock("server-only", () => ({}));

const SITE_DOMAIN = "site.example.test";

function response(result: unknown): Response {
  return Response.json({ success: true, errors: [], messages: [], result });
}

function setup(overrides: Partial<CloudflareZonePurgeDependencies> = {}) {
  const fetcher = vi.fn<typeof fetch>(async () => response([{ zone_id: "zone-1" }]));
  const read = vi.fn(async (): Promise<string | null> => null);
  const write = vi.fn(async (__input: { zoneId: string; expirationTtl: number }) => undefined);
  const clock = { now: 0 };
  const dependencies: CloudflareZonePurgeDependencies = {
    accountId: "account-1",
    client: createCloudflareApiClient({ apiToken: "token-1", fetcher }),
    configuredZoneId: "",
    siteDomain: SITE_DOMAIN,
    zoneCache: { read, write },
    lookupState: { zoneId: null, failedAt: null },
    now: () => clock.now,
    ...overrides,
  };
  return { zone: createCloudflareZonePurge(dependencies), fetcher, read, write, clock, dependencies };
}

function requestAt({ fetcher, index }: { fetcher: ReturnType<typeof vi.fn<typeof fetch>>; index: number }): Request {
  const request = fetcher.mock.calls[index]?.[0];
  if (!(request instanceof Request)) {
    throw new Error("Expected a Request at the injected HTTP boundary.");
  }
  return request;
}

afterEach(() => vi.restoreAllMocks());

describe("Cloudflare zone lookup", () => {
  test("construction has no I/O; completed values are reused without retaining pending requests", async () => {
    const { zone, fetcher, read, write } = setup();
    expect(fetcher).not.toHaveBeenCalled();
    expect(read).not.toHaveBeenCalled();
    expect(await zone.resolveZoneId()).toBe("zone-1");
    expect(await zone.resolveZoneId()).toBe("zone-1");
    expect(fetcher).toHaveBeenCalledTimes(1);
    const url = new URL(requestAt({ fetcher, index: 0 }).url);
    expect(url.pathname).toBe("/client/v4/accounts/account-1/workers/domains");
    expect(url.searchParams.get("hostname")).toBe(SITE_DOMAIN);
    expect(write).toHaveBeenCalledWith({ zoneId: "zone-1", expirationTtl: 86_400 });
  });

  test("independent graphs do not reuse another account's zone or failure clock", async () => {
    const first = setup();
    const second = setup({ accountId: "account-2", siteDomain: "other.example.test" });
    first.fetcher.mockImplementation(async () => response([{ zone_id: "zone-first" }]));
    second.fetcher.mockImplementation(async () => response([{ zone_id: "zone-second" }]));
    expect(await first.zone.resolveZoneId()).toBe("zone-first");
    expect(await second.zone.resolveZoneId()).toBe("zone-second");
  });

  test("a failed lookup backs off using the injected clock and retries at the window boundary", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const { zone, fetcher, clock, write } = setup();
    fetcher.mockRejectedValueOnce(new Error("lookup failed"));
    expect(await zone.resolveZoneId()).toBeNull();
    expect(write).not.toHaveBeenCalled();
    clock.now = 59_999;
    expect(await zone.resolveZoneId()).toBeNull();
    expect(fetcher).toHaveBeenCalledTimes(1);
    clock.now = 60_000;
    expect(await zone.resolveZoneId()).toBe("zone-1");
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  test("a cached zone bypasses HTTP; an absent domain stays unconfigured", async () => {
    const cached = setup();
    cached.read.mockResolvedValue("zone-cached");
    expect(await cached.zone.resolveZoneId()).toBe("zone-cached");
    expect(cached.fetcher).not.toHaveBeenCalled();
    expect(cached.write).not.toHaveBeenCalled();

    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const missing = setup();
    missing.fetcher.mockImplementation(async () => response([]));
    expect(await missing.zone.getConfig()).toBeNull();
    expect(missing.write).not.toHaveBeenCalled();
  });

  test("KV read/write faults do not prevent a successful zone lookup", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { zone, read, write } = setup();
    read.mockRejectedValueOnce(new Error("KV read failed"));
    write.mockRejectedValueOnce(new Error("KV write failed"));
    expect(await zone.resolveZoneId()).toBe("zone-1");
  });

  test("a configured override costs no lookup, and no credential disables purging", async () => {
    const configured = setup({ configuredZoneId: "zone-override" });
    expect(await configured.zone.getConfig()).toEqual({ zoneId: "zone-override" });
    expect(await configured.zone.isConfigured()).toBe(true);
    expect(configured.fetcher).not.toHaveBeenCalled();
    expect(configured.read).not.toHaveBeenCalled();
    const unconfigured = setup({ client: null, configuredZoneId: "zone-override" });
    expect(await unconfigured.zone.getConfig()).toBeNull();
    expect(await unconfigured.zone.isConfigured()).toBe(false);
  });
});

describe("Cloudflare zone purge HTTP boundary", () => {
  test("full purge preserves its response id and provider refusal details", async () => {
    const { zone, fetcher } = setup();
    fetcher.mockImplementationOnce(async () => response({ id: "purge-1" }));
    expect(await zone.purgeEverything({ zoneId: "zone-1" })).toEqual({ purgeId: "purge-1" });
    const request = requestAt({ fetcher, index: 0 });
    expect(request.method).toBe("POST");
    expect(new URL(request.url).pathname).toBe("/client/v4/zones/zone-1/purge_cache");
    expect(await request.json()).toEqual({ purge_everything: true });
    fetcher.mockImplementationOnce(async () => Response.json({
      success: false, result: null, errors: [{ code: 10000, message: "Authentication error" }], messages: [],
    }, { status: 403 }));
    await expect(zone.purgeEverything({ zoneId: "zone-1" })).rejects.toMatchObject({
      name: "CloudflareApiError", status: 403, message: "10000: Authentication error",
    });
  });

  test.each(["tags", "prefixes"] as const)("%s use bounded requests without omitting the tail", async (kind) => {
    const { zone, fetcher } = setup();
    fetcher.mockImplementation(async () => response(null));
    const values = Array.from({ length: ZONE_PURGE_TAGS_PER_REQUEST + 1 }, (_, index) => `value-${index}`);
    if (kind === "tags") {
      await zone.purgeTags({ zoneId: "zone-1", tags: values });
    } else {
      await zone.purgePrefixes({ zoneId: "zone-1", prefixes: values });
    }
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(await requestAt({ fetcher, index: 0 }).json()).toEqual({ [kind]: values.slice(0, ZONE_PURGE_TAGS_PER_REQUEST) });
    expect(await requestAt({ fetcher, index: 1 }).json()).toEqual({ [kind]: values.slice(ZONE_PURGE_TAGS_PER_REQUEST) });
  });

  test("empty targets perform no network request", async () => {
    const { zone, fetcher } = setup();
    await zone.purgeTags({ zoneId: "zone-1", tags: [] });
    await zone.purgePrefixes({ zoneId: "zone-1", prefixes: [] });
    expect(fetcher).not.toHaveBeenCalled();
  });
});
