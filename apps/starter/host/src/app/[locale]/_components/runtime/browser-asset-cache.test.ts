/** @aiPurpose Verify first-visit warming waits for readiness/control and releases listeners on unmount. */
import { afterEach, describe, expect, test, vi } from "vitest";

import { BROWSER_ASSET_WARM_MESSAGE, BROWSER_ASSET_WORKER_PATH } from "@xsaas/saas-client/runtime/assets/policy.ts";
import { BrowserAssetCache } from "./browser-asset-cache";

const lifecycle = vi.hoisted(() => ({ cleanup: undefined as (() => void) | undefined }));
vi.mock("react", () => ({
  useEffect: (effect: () => (() => void) | undefined) => {
    lifecycle.cleanup = effect();
  },
}));

const ORIGIN = "https://browser.example.test";
const ASSET = `${ORIGIN}/assets/first-abcdefgh.js`;

afterEach(() => {
  lifecycle.cleanup?.();
  lifecycle.cleanup = undefined;
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("BrowserAssetCache", () => {
  test("warms only observed eligible URLs once the registered worker is ready and controls the page", async () => {
    const fixture = mountFixture();
    fixture.ready.resolve();
    await settleRegistration();
    expect(fixture.postMessage).not.toHaveBeenCalled();
    fixture.worker.controller = fixture.controller;
    fixture.worker.dispatchEvent(new Event("controllerchange"));

    expect(fixture.register).toHaveBeenCalledWith(BROWSER_ASSET_WORKER_PATH, { scope: "/", updateViaCache: "none" });
    expect(fixture.postMessage).toHaveBeenCalledExactlyOnceWith({ type: BROWSER_ASSET_WARM_MESSAGE, urls: [ASSET] });
    fixture.worker.dispatchEvent(new Event("controllerchange"));
    expect(fixture.postMessage).toHaveBeenCalledOnce();
  });

  test("does not warm or retain listeners when unmounted before readiness", async () => {
    const fixture = mountFixture();
    fixture.worker.controller = fixture.controller;
    lifecycle.cleanup?.();
    fixture.ready.resolve();
    await settleRegistration();
    fixture.worker.dispatchEvent(new Event("controllerchange"));
    expect(fixture.postMessage).not.toHaveBeenCalled();
  });
});

function mountFixture() {
  const ready = Promise.withResolvers<void>();
  const register = vi.fn(async () => ({}));
  const postMessage = vi.fn();
  const controller = { scriptURL: `${ORIGIN}${BROWSER_ASSET_WORKER_PATH}`, postMessage };
  const worker = Object.assign(new EventTarget(), {
    register,
    ready: ready.promise,
    controller: null as typeof controller | null,
  });
  vi.stubEnv("NODE_ENV", "production");
  vi.stubGlobal("window", Object.assign(new EventTarget(), { isSecureContext: true, location: { origin: ORIGIN } }));
  vi.stubGlobal("document", { readyState: "complete" });
  vi.stubGlobal("navigator", { serviceWorker: worker });
  vi.stubGlobal("performance", {
    getEntriesByType: () => [ASSET, ASSET, `${ORIGIN}/api/get-session`, `${ASSET}?private=value`].map((name) => ({ name })),
  });
  void BrowserAssetCache();
  return { ready, register, postMessage, worker, controller };
}

async function settleRegistration() {
  await new Promise<void>((resolve) => {
    setImmediate(resolve);
  });
}
