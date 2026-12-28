import type { Page } from "playwright";
import { afterEach, expect, test, vi } from "vitest";
import { scanAccessibility } from "./axe";

afterEach(() => vi.unstubAllGlobals());

test("waits for fonts and finite time animations before starting axe", async () => {
  const fonts = Promise.withResolvers<void>();
  const finite = Promise.withResolvers<void>();
  const finiteFinished = vi.fn(() => finite.promise);
  const getAnimations = vi.fn(() => [{
    effect: { getComputedTiming: () => ({ endTime: 120 }) },
    get finished() { return finiteFinished(); },
  }]);
  vi.stubGlobal("document", { fonts: { ready: fonts.promise }, getAnimations });
  const fixture = startScan();
  const readiness = fixture.readiness(undefined);

  expect(getAnimations).not.toHaveBeenCalled();
  fonts.resolve();
  await vi.waitFor(() => expect(finiteFinished).toHaveBeenCalledOnce());
  expect(fixture.evaluate).toHaveBeenCalledTimes(1);
  finite.resolve();
  await readiness;
  fixture.ready.resolve();
  await expect(fixture.scan).resolves.toEqual(fixture.result);
  expect(fixture.evaluate).toHaveBeenCalledTimes(3);
});

test("does not wait for scroll percentages, missing effects or infinite timelines", async () => {
  const never = new Promise<void>(() => {});
  const finished = vi.fn(() => never);
  const endTimes = [{ value: 0, unit: "percent" }, undefined, Infinity, -Infinity, NaN];
  const animations = endTimes.map((endTime) => ({
    effect: endTime === undefined ? null : { getComputedTiming: () => ({ endTime }) },
    get finished() { return finished(); },
  }));
  vi.stubGlobal("document", { fonts: { ready: Promise.resolve() }, getAnimations: () => animations });
  const fixture = startScan();
  await fixture.readiness(undefined);
  expect(finished).not.toHaveBeenCalled();
  fixture.ready.resolve();
  await expect(fixture.scan).resolves.toEqual(fixture.result);
  expect(fixture.evaluate).toHaveBeenCalledTimes(3);
});

function startScan() {
  const ready = Promise.withResolvers<void>();
  const result = { passes: 1, violations: [], incomplete: [] };
  const evaluate = vi.fn<Page["evaluate"]>()
    .mockReturnValueOnce(ready.promise)
    .mockResolvedValueOnce(undefined)
    .mockResolvedValueOnce(result);
  // Only evaluate is consumed by the helper; the callback runs against the document fixture above.
  const scan = scanAccessibility({ page: { evaluate } });
  const readiness = evaluate.mock.calls[0][0];
  if (typeof readiness !== "function") {
    throw new Error("Expected the browser readiness callback");
  }
  return { ready, result, evaluate, scan, readiness };
}
