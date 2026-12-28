/** @aiPurpose Keep shared E2E helper failure diagnostics bound to the locator's actual page. */
import { expect, test, vi } from "vitest";

import { clickHydratedLocator, fillHydratedField } from "@xsaas/app/tests/e2e/app-frame.ts";

vi.mock("@xsaas/app/tests/e2e/e2e-environment.mjs", () => ({
  getE2ERuntimeEnv: () => ({ E2E_BASE_URL: "http://localhost:18788" }),
  scaleE2ETimeout: (timeout) => timeout,
}));

test("field hydration failures describe the isolated field page instead of a closed shared page", async () => {
  const { target, page, hydrationSnapshot } = isolatedField();
  await expect(fillHydratedField({ field: target, value: "draft" })).rejects.toThrow(
    "page=http://localhost:18788/sign-in"
  );
  expect(hydrationSnapshot).toHaveBeenCalledOnce();
  expect(page.locator).toHaveBeenCalledWith("html");
  expect(page.evaluate).toHaveBeenCalledOnce();
});

test("click failures retain the actual page bootstrap snapshot and the original failure", async () => {
  const { target, page, ownershipError } = isolatedField();
  const error = await clickHydratedLocator(target).catch((failure) => failure);
  expect(error.message).toContain("ownership unavailable");
  expect(error.message).toContain("page=http://localhost:18788/sign-in");
  expect(error.message).toContain("Isolated page: shared app-frame network/error capture does not apply.");
  expect(error.message).toContain('"bootstrapState":"starting"');
  expect(error.cause.message).toBe("ownership unavailable");
  expect(error.cause).toBe(ownershipError);
  expect(error.message).toContain('"count":1');
  expect(target.count).toHaveBeenCalledOnce();
  expect(page.locator).toHaveBeenCalledWith("html");
  expect(page.evaluate).toHaveBeenCalledOnce();
});

function isolatedField() {
  const ownershipError = new Error("ownership unavailable");
  const hydrationSnapshot = vi.fn().mockResolvedValue({
    bootstrapState: "starting",
    rootPresent: false,
    documentReadyState: "interactive",
    moduleScripts: [],
  });
  const page = {
    isClosed: () => false,
    url: () => "http://localhost:18788/sign-in?redirect=private-draft",
    locator: vi.fn(() => ({ evaluate: hydrationSnapshot })),
    evaluate: vi.fn().mockResolvedValue([]),
  };
  const target = {
    page: () => page,
    count: vi.fn().mockResolvedValue(1),
    focus: vi.fn().mockResolvedValue(undefined),
    first: () => ({ evaluate: vi.fn().mockResolvedValue({ snapshotAvailable: true }) }),
    evaluate: vi.fn().mockRejectedValue(ownershipError),
  };
  return { target, page, hydrationSnapshot, ownershipError };
}
