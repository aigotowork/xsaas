import { afterEach, expect, test, vi } from "vitest";
import type { CmsDependencies } from "@xsaas/saas-server/modules/cms/contracts.ts";

vi.mock("server-only", () => ({}));
const adapters = vi.hoisted(() => ({ revalidate: vi.fn(), create: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: adapters.revalidate }));
vi.mock("@xsaas/saas-server/composition/cms/index.ts", () => ({ createApplicationCmsService: adapters.create }));

import { createFrameworkCmsService } from "./application-cms";

afterEach(() => {
  vi.restoreAllMocks();
  vi.resetAllMocks();
});

test("framework CMS receives explicit native effects and postcommit completion failure does not invite replay", () => {
  const service = { committed: true };
  adapters.create.mockReturnValue(service);
  expect(createFrameworkCmsService()).toBe(service);
  const effects: Pick<CmsDependencies, "revalidatePath"> = adapters.create.mock.calls[0][0];
  effects.revalidatePath("/docs/current");
  expect(adapters.revalidate).toHaveBeenCalledExactlyOnceWith("/docs/current");
  const failure = new Error("native revalidation unavailable");
  adapters.revalidate.mockImplementation(() => { throw failure; });
  const warning = vi.spyOn(console, "warn").mockImplementation(() => {});
  expect(() => effects.revalidatePath("/docs/previous")).not.toThrow();
  expect(warning).toHaveBeenCalledWith("CMS path revalidation failed", { path: "/docs/previous", error: failure });
  expect(adapters.create).toHaveBeenCalledTimes(1);
  warning.mockRestore();
});

test("each Action invocation constructs its own service without running completion at construction", () => {
  const first = { invocation: "first" };
  const second = { invocation: "second" };
  adapters.create.mockReturnValueOnce(first).mockReturnValueOnce(second);
  expect(createFrameworkCmsService()).toBe(first);
  expect(createFrameworkCmsService()).toBe(second);
  expect(adapters.create).toHaveBeenCalledTimes(2);
  expect(adapters.revalidate).not.toHaveBeenCalled();
});

test("service construction failure remains a failure before any framework completion", () => {
  const failure = new Error("CMS assembly unavailable");
  adapters.create.mockImplementation(() => { throw failure; });
  const warning = vi.spyOn(console, "warn").mockImplementation(() => {});
  expect(createFrameworkCmsService).toThrow(failure);
  expect(adapters.create).toHaveBeenCalledTimes(1);
  expect(adapters.revalidate).not.toHaveBeenCalled();
  expect(warning).not.toHaveBeenCalled();
});
