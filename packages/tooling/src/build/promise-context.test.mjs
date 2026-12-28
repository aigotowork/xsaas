import { describe, expect, test } from "vitest";
import { createPromiseContextWorker } from "./promise-context-runtime.mjs";

const natives = `
export function optimize({fn,args}) {
  for (let round=0;round<5&&!%ActiveTierIsTurbofan(fn);round++) {
    %PrepareFunctionForOptimization(fn);
    for (let i=0;i<20;i++) fn(...args());
    %OptimizeFunctionOnNextCall(fn);
    fn(...args());
  }
  return %ActiveTierIsTurbofan(fn);
}
export function isTurbofanned(fn) { return %ActiveTierIsTurbofan(fn); }
`;

describe("optimized isolate loads on the native Workers runtime", () => {
  test.each(["routeModules", "serverReferences", "keyedValues"])("keeps each %s waiter's body and subrequest in its own invocation", async (scenario) => {
    const worker = await createPromiseContextWorker({ natives });
    try {
      const origin = "http://worker/";
      const start = worker.dispatchFetch(`${origin}start?scenario=${scenario}`);
      let started = false;
      for (let count = 0; count < 500 && !started; count++) {
        started = await (await worker.dispatchFetch(`${origin}started`)).json();
        if (!started) {
          await new Promise((resolve) => {
            setTimeout(resolve, 10);
          });
        }
      }
      expect(started).toBe(true);
      const replies = Promise.all(["first", "second"].map(async (body) => {
        const response = await worker.dispatchFetch(`${origin}join?scenario=${scenario}`, { method: "POST", body });
        return { status: response.status, data: await response.json() };
      }));
      expect(await (await start).json()).toEqual({ primed: true, created: true, joined: 2 });
      expect(await replies).toEqual([
        { status: 200, data: { body: "first", upstream: "own I/O" } },
        { status: 200, data: { body: "second", upstream: "own I/O" } },
      ]);
    } finally {
      await worker.dispose();
    }
  }, 30_000);
});
