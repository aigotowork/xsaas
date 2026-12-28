/** @aiPurpose Preserve fresh native cookies and isolate request/response capabilities across overlapping HTTP invocations. */
import { beforeEach, expect, test, vi } from "vitest";
import { applyRequestTransportHeaders, hasRequestTransport, readRequestTransportHeaders, runWithRequestTransport } from "./request-transport";

const framework = vi.hoisted(() => ({ read: vi.fn(), apply: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@xsaas/saas-vinext/utils/request-transport.ts", () => ({
  readFrameworkRequestHeaders: framework.read,
  applyFrameworkResponseHeaders: framework.apply,
}));

beforeEach(() => {
  vi.resetAllMocks();
});

test("missing transport refuses headers and effects without acquiring framework state", async () => {
  await expect(readRequestTransportHeaders()).rejects.toThrow("Request transport is not installed");
  await expect(applyRequestTransportHeaders(new Headers())).rejects.toThrow("Request transport is not installed");
  expect(framework.read).not.toHaveBeenCalled();
  expect(framework.apply).not.toHaveBeenCalled();
});

test("HTTP reads observe native cookie writes without acquiring a framework request", async () => {
  let cookie = "session=before";
  const apply = vi.fn(async (headers: Headers) => {
    cookie = headers.get("set-cookie")!.split(";")[0];
  });
  await runWithRequestTransport({
    getRequestHeaders: async () => new Headers({ cookie }),
    applyResponseHeaders: apply,
    run: async () => {
      expect(hasRequestTransport()).toBe(true);
      expect((await readRequestTransportHeaders()).get("cookie")).toBe("session=before");
      await applyRequestTransportHeaders(new Headers({ "set-cookie": "session=after; Path=/" }));
      expect((await readRequestTransportHeaders()).get("cookie")).toBe("session=after");
    },
  });
  expect(apply).toHaveBeenCalledTimes(1);
  expect(framework.read).not.toHaveBeenCalled();
  expect(framework.apply).not.toHaveBeenCalled();
  expect(hasRequestTransport()).toBe(false);
});

test("nested failure restores the caller's capabilities and never falls back", async () => {
  await runWithRequestTransport({
    getRequestHeaders: async () => new Headers({ cookie: "session=outer" }),
    applyResponseHeaders: async () => {},
    run: async () => {
      await expect(runWithRequestTransport({
        getRequestHeaders: async () => { throw new Error("HTTP headers unavailable"); },
        applyResponseHeaders: async () => {},
        run: readRequestTransportHeaders,
      })).rejects.toThrow("HTTP headers unavailable");
      expect((await readRequestTransportHeaders()).get("cookie")).toBe("session=outer");
    },
  });
  expect(framework.read).not.toHaveBeenCalled();
  expect(hasRequestTransport()).toBe(false);
});

test("overlapping invocations keep distinct readers and response destinations", async () => {
  const entered = deferred();
  const release = deferred();
  const firstWrites: Headers[] = [];
  const secondWrites: Headers[] = [];
  const first = runWithRequestTransport({
    getRequestHeaders: async () => new Headers({ cookie: "session=first" }),
    applyResponseHeaders: async (headers) => { firstWrites.push(headers); },
    run: async () => {
      entered.resolve();
      await release.promise;
      await applyRequestTransportHeaders(new Headers({ "set-cookie": "first=1" }));
      return (await readRequestTransportHeaders()).get("cookie");
    },
  });
  await entered.promise;
  const second = runWithRequestTransport({
    getRequestHeaders: async () => new Headers({ cookie: "session=second" }),
    applyResponseHeaders: async (headers) => { secondWrites.push(headers); },
    run: async () => {
      await applyRequestTransportHeaders(new Headers({ "set-cookie": "second=1" }));
      return (await readRequestTransportHeaders()).get("cookie");
    },
  });
  release.resolve();
  expect(await Promise.all([first, second])).toEqual(["session=first", "session=second"]);
  expect(firstWrites.map((headers) => headers.get("set-cookie"))).toEqual(["first=1"]);
  expect(secondWrites.map((headers) => headers.get("set-cookie"))).toEqual(["second=1"]);
  expect(framework.read).not.toHaveBeenCalled();
  expect(framework.apply).not.toHaveBeenCalled();
  expect(hasRequestTransport()).toBe(false);
});

test("a failed response effect propagates and releases the HTTP scope", async () => {
  await expect(runWithRequestTransport({
    getRequestHeaders: async () => new Headers(),
    applyResponseHeaders: async () => { throw new Error("response unavailable"); },
    run: () => applyRequestTransportHeaders(new Headers({ "set-cookie": "session=new" })),
  })).rejects.toThrow("response unavailable");
  expect(framework.apply).not.toHaveBeenCalled();
  expect(hasRequestTransport()).toBe(false);
});

function deferred(): { promise: Promise<void>; resolve(): void } {
  let resolve = () => {};
  const promise = new Promise<void>((complete) => { resolve = complete; });
  return { promise, resolve };
}
