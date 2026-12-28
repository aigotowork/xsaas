/** @aiPurpose Pin browser response EOF, real cancellation, truncation and deadline semantics. */
import { createServer, type ServerResponse } from "node:http";
import { createGzip, constants as zlibConstants } from "node:zlib";
import { chromium, type Page } from "playwright";
import { expect, test } from "vitest";

import { completeBrowserResponse, observeBrowserResponseBodies } from "./browser-response";

const payload = Array.from({ length: 800 }, (_, index) => `${index}:${Math.imul(index, 2654435761) >>> 0}: browser response completion\n`).join("");

test("accepts complete gzip tee bodies with their original network evidence", async () => {
  await withResponseFixture(async ({ page, origin }) => {
    const response = await completeBrowserResponse({
      page, label: "complete fixture", receive: () => receiveFixtureResponse({ page, url: `${origin}/complete` }),
    });
    expect(response.status()).toBe(200);
    const outcome = await page.evaluate(() => window.__responseFixtureOutcome);
    expect(outcome).toEqual({ bytes: new TextEncoder().encode(payload).byteLength, text: payload });
    expect(await page.evaluate(() => window.__browserResponseBodies?.[0]?.state)).toBe("complete");
  });
});

test("rejects ambiguous body identity even when both responses finish", async () => {
  await withResponseFixture(async ({ page, origin }) => {
    await receiveFixtureResponse({ page, url: `${origin}/complete` });
    await page.evaluate(() => window.__responseFixtureOutcome);
    await expect(completeBrowserResponse({
      page, label: "ambiguous fixture", receive: () => receiveFixtureResponse({ page, url: `${origin}/complete` }),
    })).rejects.toThrow(/Ambiguous response body identity/);
  });
});

test.each(["truncated", "aborted", "stalled"])("rejects a %s browser body within its deadline", async (mode) => {
  await withResponseFixture(async ({ page, origin, terminate }) => {
    const check = completeBrowserResponse({
      page, label: mode, timeoutMs: mode === "stalled" ? 500 : 3000,
      receive: async () => {
        const response = await receiveFixtureResponse({ page, url: `${origin}/${mode}` });
        if (mode === "truncated") {
          terminate();
        } else if (mode === "aborted") {
          await page.evaluate(() => window.__responseFixtureController?.abort());
        }
        return response;
      },
    });
    await expect(check).rejects.toThrow(mode === "stalled" ? /did not complete within/ : /body read failed/);
  });
});

async function receiveFixtureResponse({ page, url }: { page: Page; url: string }) {
  const response = page.waitForResponse(url);
  await page.evaluate((target) => {
    window.__responseFixtureController = new AbortController();
    window.__responseFixtureOutcome = (async () => {
      const fetched = await fetch(target, { headers: { rsc: "1" }, signal: window.__responseFixtureController?.signal });
      if (!fetched.body) {
        throw new Error("Fixture response has no body");
      }
      const [react, cache] = fetched.body.tee();
      const [text, buffer] = await Promise.all([new Response(react).text(), new Response(cache).arrayBuffer()]);
      return { text, bytes: buffer.byteLength };
    })().catch((error: unknown) => ({ error: String(error) }));
  }, url);
  return response;
}

async function withResponseFixture(run: (fixture: ResponseFixture) => Promise<void>): Promise<void> {
  let pending: ServerResponse | undefined;
  const server = createServer((request, response) => {
    if (request.url === "/") {
      response.writeHead(200, { "content-type": "text/html" });
      response.end("<!doctype html><title>Response completion fixture</title>");
      return;
    }
    response.writeHead(200, { "content-type": "text/x-component", "content-encoding": "gzip", "cache-control": "no-store" });
    const gzip = createGzip();
    gzip.pipe(response);
    response.on("close", () => gzip.destroy());
    gzip.write(payload.slice(0, 10000));
    if (request.url === "/complete") {
      gzip.end(payload.slice(10000));
    } else {
      pending = response;
      gzip.flush(zlibConstants.Z_SYNC_FLUSH);
    }
  });
  const browser = await chromium.launch({ headless: true });
  try {
    await new Promise<void>((resolve) => { server.listen(0, "127.0.0.1", resolve); });
    const address = server.address();
    if (!address || typeof address === "string") {
      throw new Error("Expected fixture server port");
    }
    const page = await browser.newPage();
    await observeBrowserResponseBodies(page);
    const origin = `http://127.0.0.1:${address.port}`;
    await page.goto(origin);
    await run({ page, origin, terminate: () => pending?.destroy() });
  } finally {
    await browser.close();
    server.closeAllConnections();
    await new Promise<void>((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  }
}

interface ResponseFixture {
  page: Page;
  origin: string;
  terminate(): void;
}

declare global {
  interface Window {
    __responseFixtureController?: AbortController;
    __responseFixtureOutcome?: Promise<{ text: string; bytes: number } | { error: string }>;
  }
}
