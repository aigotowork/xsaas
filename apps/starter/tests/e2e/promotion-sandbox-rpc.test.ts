/** @aiPurpose Exercise original native RPC consumption and independent network evidence without any provider operation. */
import { createServer, type ServerResponse } from "node:http";
import { StandardRPCJsonSerializer, StandardRPCSerializer } from "@orpc/client/standard";
import { chromium, type Page, type Request as BrowserRequest } from "playwright";
import { expect, onTestFailed, test } from "vitest";
import { browserRpcSerialization } from "@xsaas/saas-server/contracts/browser-rpc-serialization.ts";
import { isSandboxCheckoutRequest, observeSandboxCheckoutResponse, readSandboxCheckoutCommand,
  readSandboxCheckoutResult, sandboxCheckoutRpcUrl } from "./promotion-sandbox-rpc.ts";

const codec = new StandardRPCSerializer(new StandardRPCJsonSerializer(browserRpcSerialization));
const workspaceId = "fixture-workspace";
const productRef = { id: "fixture-product", revision: 1 };
const originalRequestKey = "fixture-original-request";
const command = { quantity: 1, requestKey: originalRequestKey, productRef, resource: undefined };
const requestBody = JSON.stringify(codec.serialize({ params: { teamId: workspaceId }, body: command }));
const success = { purchaseId: "fixture-purchase", payment: "pending", url: null };
const problem = { code: "CONFLICT", detail: "Original operation is not confirmed" };

test.each(["success", "problem"] as const)("observes the original native %s body and restores fetch without replaying or draining it", async (mode) => {
  await withRpcFixture({ mode, run: async ({ page, url, requestCount }) => {
    const observer = await observeSandboxCheckoutResponse({ page, url });
    try {
      const request = await receiveRpcResponse({ page, url, consumption: mode === "problem" ? "json" : "text" });
      expect(isSandboxCheckoutRequest({ request, page, url })).toBe(true);
      expect(readSandboxCheckoutCommand({ body: request.postDataJSON(), workspaceId, productRef, originalRequestKey }))
        .toEqual({ workspaceId, ...command });
      const evidence = await observer.complete({ request, deadline: Date.now() + 3000 });
      const outcome = await page.evaluate(() => window.__sandboxRpcFixtureOutcome);
      expect(outcome).toEqual({ bodyUsed: true, nativeResponse: true, text: mode === "problem" ? JSON.stringify(problem) : JSON.stringify(codec.serialize(success)) });
      expect(evidence.networkTerminal).toBe("requestfinished");
      expect(observer.bodyReads).toBe(1);
      expect(requestCount()).toBe(1);
      expect(readSandboxCheckoutResult(evidence)).toEqual(mode === "problem" ? { kind: "refusal" } : { kind: "success", data: success });
    } finally {
      await observer.dispose();
    }
    expect(await page.evaluate(() => window.fetch === window.__sandboxRpcFixtureFetch && !window.__sandboxCheckoutRpcObservation)).toBe(true);
    // Reusing this Page must arm a new observation, not retain the first invocation's body.
    const next = await observeSandboxCheckoutResponse({ page, url });
    try {
      const request = await receiveRpcResponse({ page, url, consumption: mode === "problem" ? "json" : "text" });
      await next.complete({ request, deadline: Date.now() + 3000 });
      expect(next.bodyReads).toBe(1);
      expect(requestCount()).toBe(2);
    } finally {
      await next.dispose();
    }
  } });
});

test("an unread original native response cannot prove client consumption", async () => {
  const startedAt = Date.now();
  const evidence = { stage: "fixture", requestFinished: false, requestFailed: false, serverFinishes: 0, bodyReads: 0 };
  let snapshot = () => {};
  onTestFailed(() => { snapshot(); console.info("[sandbox-rpc-unread]", JSON.stringify({ ...evidence, elapsedMs: Date.now() - startedAt })); });
  await withRpcFixture({ mode: "success", run: async ({ page, url, requestCount, serverFinishes }) => {
    evidence.stage = "observer";
    const observer = await observeSandboxCheckoutResponse({ page, url });
    const finished = (request: BrowserRequest) => {
      if (isSandboxCheckoutRequest({ request, page, url })) {
        evidence.requestFinished = true;
      }
    };
    const failed = (request: BrowserRequest) => {
      if (isSandboxCheckoutRequest({ request, page, url })) {
        evidence.requestFailed = true;
      }
    };
    page.on("requestfinished", finished);
    page.on("requestfailed", failed);
    snapshot = () => { evidence.serverFinishes = serverFinishes(); evidence.bodyReads = observer.bodyReads; };
    try {
      evidence.stage = "request";
      const request = await receiveRpcResponse({ page, url, consumption: "unread" });
      expect(isSandboxCheckoutRequest({ request, page, url })).toBe(true);
      evidence.stage = "headers";
      const response = await request.response();
      expect(response).not.toBeNull();
      expect(response?.request()).toBe(request);
      expect(response?.status()).toBe(200);
      expect(response?.headers()).toMatchObject({
        "content-type": "application/json",
        "cache-control": "no-store",
        "content-length": String(Buffer.byteLength(JSON.stringify(codec.serialize(success)))),
      });
      snapshot();
      evidence.stage = "original-unread-outcome";
      expect(await page.evaluate(() => window.__sandboxRpcFixtureOutcome)).toEqual({ bodyUsed: false, nativeResponse: true, text: null });
      const originalResponse = await page.evaluateHandle(() => window.__sandboxRpcFixtureResponse);
      try {
        expect(await originalResponse.evaluate((original) => ({
          bodyUsed: original?.bodyUsed,
          nativeResponse: original !== undefined && original === window.__sandboxRpcFixtureResponse,
        }))).toEqual({ bodyUsed: false, nativeResponse: true });
        expect(observer.bodyReads).toBe(0);
        expect(requestCount()).toBe(1);
        evidence.stage = "consumption-negative";
        await expect(observer.complete({ request, deadline: Date.now() + 500 })).rejects.toThrow("sandbox_checkout_original_deadline_exhausted");
        expect(await originalResponse.evaluate((original) => ({
          bodyUsed: original?.bodyUsed,
          nativeResponse: original !== undefined && original === window.__sandboxRpcFixtureResponse,
        }))).toEqual({ bodyUsed: false, nativeResponse: true });
        expect(response?.request()).toBe(request);
        expect(observer.bodyReads).toBe(0);
        expect(requestCount()).toBe(1);
        evidence.stage = "assertions-complete";
      } finally {
        await originalResponse.dispose();
      }
    } finally {
      snapshot();
      evidence.stage += ":dispose";
      page.off("requestfinished", finished);
      page.off("requestfailed", failed);
      await observer.dispose();
    }
  } });
});

test.each(["truncated", "aborted", "stalled"] as const)("rejects %s original body consumption within the unchanged deadline", async (mode) => {
  await withRpcFixture({ mode, run: async ({ page, url, terminate }) => {
    const observer = await observeSandboxCheckoutResponse({ page, url });
    try {
      const request = await receiveRpcResponse({ page, url, consumption: "text" });
      expect(await request.response()).not.toBeNull();
      if (mode === "truncated") {
        terminate();
      } else if (mode === "aborted") {
        await page.evaluate(() => window.__sandboxRpcFixtureController?.abort());
      }
      await expect(observer.complete({ request, deadline: Date.now() + (mode === "stalled" ? 500 : 3000) }))
        .rejects.toThrow(mode === "stalled" ? "sandbox_checkout_original_deadline_exhausted" : "sandbox_checkout_consumed_body_not_proven");
    } finally {
      await observer.dispose();
    }
  } });
});

test.each(["twice", "duplicate"] as const)("refuses ambiguous %s reads even after network completion", async (consumption) => {
  await withRpcFixture({ mode: "success", run: async ({ page, url, requestCount }) => {
    const observer = await observeSandboxCheckoutResponse({ page, url });
    try {
      const request = await receiveRpcResponse({ page, url, consumption });
      await page.evaluate(() => window.__sandboxRpcFixtureOutcome);
      await expect.poll(() => observer.bodyReads).toBe(2);
      expect(requestCount()).toBe(consumption === "duplicate" ? 2 : 1);
      await expect(observer.complete({ request, deadline: Date.now() + 3000 })).rejects.toThrow("sandbox_checkout_consumed_body_not_proven");
    } finally {
      await observer.dispose();
    }
  } });
});

test("unrelated fetch consumption cannot satisfy the selected operation or supply its network terminal", async () => {
  await withRpcFixture({ mode: "success", run: async ({ page, url }) => {
    const observer = await observeSandboxCheckoutResponse({ page, url });
    try {
      const unrelated = await receiveRpcResponse({ page, url: new URL("/unrelated", url).href, consumption: "text" });
      await page.evaluate(() => window.__sandboxRpcFixtureOutcome);
      expect(observer.bodyReads).toBe(0);
      expect(isSandboxCheckoutRequest({ request: unrelated, page, url })).toBe(false);
      await expect(observer.complete({ request: unrelated, deadline: Date.now() + 3000 })).rejects.toThrow("sandbox_checkout_unexpected_request");
    } finally {
      await observer.dispose();
    }
  } });
});

async function receiveRpcResponse({ page, url, consumption }: { page: Page; url: string; consumption: Consumption }): Promise<BrowserRequest> {
  const requested = page.waitForRequest((request) => request.url() === url && request.method() === "POST");
  await page.evaluate(({ target, body, consume }) => {
    window.__sandboxRpcFixtureController = new AbortController();
    async function read(): Promise<RpcFixtureOutcome> {
      const response = await fetch(new Request(target, { method: "POST", headers: { "content-type": "application/json" },
        body, signal: window.__sandboxRpcFixtureController?.signal }));
      let text: string | null = null;
      if (consume === "json") {
        text = JSON.stringify(await response.json());
      } else if (consume !== "unread") {
        text = await response.text();
        if (consume === "twice") {
          await response.text();
        }
      }
      return { bodyUsed: response.bodyUsed, nativeResponse: response === window.__sandboxRpcFixtureResponse, text };
    }
    window.__sandboxRpcFixtureOutcome = (consume === "duplicate" ? Promise.all([read(), read()]).then(([first]) => first) : read())
      .catch((error: unknown) => ({ error: error instanceof Error ? error.name : "unknown" }));
  }, { target: url, body: requestBody, consume: consumption });
  return requested;
}

async function withRpcFixture({ mode, run }: { mode: FixtureMode; run(fixture: RpcFixture): Promise<void> }): Promise<void> {
  let pending: ServerResponse | undefined;
  let count = 0;
  let completedResponses = 0;
  const server = createServer((request, response) => {
    if (request.url === "/") {
      response.writeHead(200, { "content-type": "text/html" });
      response.end("<!doctype html><title>Native RPC observation fixture</title>");
      return;
    }
    if (request.method === "POST") {
      count++;
      response.once("finish", () => { completedResponses++; });
    }
    const body = JSON.stringify(mode === "problem" ? problem : codec.serialize(success));
    response.writeHead(mode === "problem" ? 409 : 200, { "content-type": mode === "problem" ? "application/problem+json" : "application/json",
      "content-length": Buffer.byteLength(body), "cache-control": "no-store" });
    if (["truncated", "aborted", "stalled"].includes(mode)) {
      pending = response;
      response.write(body.slice(0, 10));
    } else {
      response.end(body);
    }
  });
  const browser = await chromium.launch({ headless: true });
  try {
    await new Promise<void>((resolve) => { server.listen(0, "127.0.0.1", resolve); });
    const address = server.address();
    if (!address || typeof address === "string") {
      throw new Error("Expected local fixture server port");
    }
    const origin = `http://127.0.0.1:${address.port}`;
    const page = await browser.newPage();
    await page.goto(origin);
    await page.evaluate(() => {
      const nativeFetch = window.fetch;
      window.fetch = function (...args) {
        return nativeFetch.apply(window, args).then((response) => {
          window.__sandboxRpcFixtureResponse = response;
          return response;
        });
      };
      window.__sandboxRpcFixtureFetch = window.fetch;
    });
    await run({ page, url: sandboxCheckoutRpcUrl(origin), requestCount: () => count, serverFinishes: () => completedResponses, terminate: () => pending?.destroy() });
  } finally {
    await browser.close();
    server.closeAllConnections();
    await new Promise<void>((resolve, reject) => { server.close((error) => error ? reject(error) : resolve()); });
  }
}

type FixtureMode = "success" | "problem" | "truncated" | "aborted" | "stalled";
type Consumption = "text" | "json" | "unread" | "twice" | "duplicate";
type RpcFixtureOutcome = { bodyUsed: boolean; nativeResponse: boolean; text: string | null } | { error: string };
interface RpcFixture {
  page: Page;
  url: string;
  requestCount(): number;
  serverFinishes(): number;
  terminate(): void;
}

declare global {
  interface Window {
    __sandboxRpcFixtureFetch?: typeof fetch;
    __sandboxRpcFixtureResponse?: Response;
    __sandboxRpcFixtureController?: AbortController;
    __sandboxRpcFixtureOutcome?: Promise<RpcFixtureOutcome>;
  }
}
