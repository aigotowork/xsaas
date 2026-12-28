/** @aiPurpose Exercise the actual asset worker's bounded message admission and retention with native requests and responses. */
import { afterEach, describe, expect, test, vi } from "vitest";

import { BROWSER_ASSET_WARM_LIMIT, BROWSER_ASSET_WARM_MESSAGE } from "./policy";

const ORIGIN = "https://assets.example";
const ASSET = `${ORIGIN}/assets/first-abcdefgh.js`;
const IMMUTABLE_HEADERS = { "content-type": "text/javascript", "cache-control": "public, max-age=31536000, immutable" };

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("asset worker first-visit warming", () => {
  test("retains an observed asset without credentials and reuses the existing cache on repeated messages", async () => {
    const fixture = await workerFixture();
    await fixture.send({ urls: [ASSET, ASSET, `${ORIGIN}/api/get-session`, `${ASSET}?private=value`, `https://other.example/assets/a-abcdefgh.js`] });
    expect(fixture.fetchMock).toHaveBeenCalledOnce();
    expect(fixture.fetchMock.mock.calls[0][0]).toMatchObject({ credentials: "omit", mode: "same-origin", redirect: "error", url: ASSET });
    expect([...fixture.retained.keys()]).toEqual([ASSET]);
    await fixture.send({ urls: [ASSET] });
    expect(fixture.fetchMock).toHaveBeenCalledOnce();
  });

  test.each(["origin", "worker-source", "missing-source", "missing-client", "foreign-client", "oversized", "malformed", "unknown-message"])("rejects %s messages before fetching", async (refusal) => {
    const fixture = await workerFixture();
    const input: MessageInput = { urls: [ASSET] };
    switch (refusal) {
      case "origin":
        input.origin = "https://other.example";
        break;
      case "worker-source":
        input.source = { id: "worker", type: "serviceworker" };
        break;
      case "missing-source":
        input.source = null;
        break;
      case "missing-client":
        fixture.getClient.mockResolvedValue(undefined);
        break;
      case "foreign-client":
        fixture.getClient.mockResolvedValue({ type: "window", url: "https://other.example/page" });
        break;
      case "oversized":
        input.urls = Array.from({ length: BROWSER_ASSET_WARM_LIMIT + 1 }, () => ASSET);
        break;
      case "malformed":
        input.urls = [ASSET, null];
        break;
      case "unknown-message":
        input.type = "unrelated-message";
        break;
    }
    await fixture.send(input);
    expect(fixture.fetchMock).not.toHaveBeenCalled();
    expect(fixture.retained.size).toBe(0);
  });

  test("shares pending warming and keeps disallowed responses and failed assets outside storage", async () => {
    const fixture = await workerFixture();
    fixture.fetchMock.mockImplementation(async (request) => {
      if (request.url.includes("missing")) {
        throw new TypeError("Offline asset");
      }
      const headers = request.url.includes("private")
        ? { ...IMMUTABLE_HEADERS, "cache-control": "private, immutable" }
        : IMMUTABLE_HEADERS;
      return new Response("asset", { headers });
    });
    const first = fixture.send({ urls: [`${ORIGIN}/assets/private-abcdefgh.js`, `${ORIGIN}/assets/missing-abcdefgh.js`, ASSET] });
    await fixture.send({ urls: [`${ORIGIN}/assets/ignored-abcdefgh.js`] });
    await first;
    expect(fixture.fetchMock).toHaveBeenCalledTimes(3);
    expect([...fixture.retained.keys()]).toEqual([ASSET]);
  });
});

async function workerFixture() {
  vi.resetModules();
  const retained = new Map<string, Response>();
  const listeners = new Map<string, (event: WorkerMessage) => void>();
  const getClient = vi.fn(async (): Promise<{ type: string; url: string } | undefined> => ({ type: "window", url: `${ORIGIN}/sign-in` }));
  const fetchMock = vi.fn(async (__request: Request) => new Response("asset", { headers: IMMUTABLE_HEADERS }));
  const cache = {
    match: async (request: Request) => retained.get(request.url)?.clone(),
    put: async (request: Request, response: Response) => {
      retained.set(request.url, new Response(await response.text(), { headers: response.headers }));
    },
    keys: async () => [...retained.keys()].map((url) => new Request(url)),
    delete: async (request: Request) => retained.delete(request.url),
  };
  vi.stubGlobal("__BROWSER_ASSET_BUILD_ID__", "unit-fixture");
  vi.stubGlobal("self", {
    location: { origin: ORIGIN },
    clients: { get: getClient },
    addEventListener: (type: string, listener: (event: WorkerMessage) => void) => {
      listeners.set(type, listener);
    },
  });
  vi.stubGlobal("caches", { open: async () => cache });
  vi.stubGlobal("fetch", fetchMock);
  await import("./worker.js");

  async function send({ urls, origin = ORIGIN, type = BROWSER_ASSET_WARM_MESSAGE, source = { id: "client-fixture", type: "window" } }: MessageInput) {
    const pending: Promise<unknown>[] = [];
    listeners.get("message")!({ data: { type, urls }, origin, source, waitUntil: (promise) => pending.push(promise) });
    for (let index = 0; index < pending.length; index++) {
      await pending[index];
    }
  }
  return { send, getClient, fetchMock, retained };
}

interface MessageInput {
  urls: unknown[];
  origin?: string;
  type?: string;
  source?: { id: string; type: string } | null;
}

interface WorkerMessage {
  data: unknown;
  origin: string;
  source: MessageInput["source"];
  waitUntil: (promise: Promise<unknown>) => void;
}
