/** @aiPurpose Verify invocation ownership, concurrent promise reuse and mutation isolation. */
import { expect, test, vi } from "vitest";
import { hasRequestReadScope, readInRequestScope, runWithRequestReadScope } from "./request-read-scope";

vi.mock("server-only", () => ({}));

test("concurrent reads share a pending promise only within one readonly invocation", async () => {
  const key = Symbol();
  const read = vi.fn(async () => ({ id: crypto.randomUUID() }));
  const first = await runWithRequestReadScope({ method: "GET", run: async () => {
    const left = readInRequestScope({ key, read });
    const right = readInRequestScope({ key, read });
    expect(right).toBe(left);
    return left;
  } });
  const second = await runWithRequestReadScope({ method: "HEAD", run: () => readInRequestScope({ key, read }) });
  expect(second).not.toBe(first);
  expect(read).toHaveBeenCalledTimes(2);
  expect(hasRequestReadScope()).toBe(false);
});

test("overlapping invocations keep separate reads", async () => {
  const key = Symbol();
  const results = await Promise.all(["a", "b"].map((userId) => runWithRequestReadScope({ method: "GET", run: async () => {
    const first = readInRequestScope({ key, read: async () => userId });
    await Promise.resolve();
    expect(readInRequestScope({ key, read: async () => "wrong" })).toBe(first);
    return first;
  } })));
  expect(results).toEqual(["a", "b"]);
});

test("POST masks an inherited readonly store and sees writes between identity reads", async () => {
  const key = Symbol();
  let role = "admin";
  const read = () => role;
  await runWithRequestReadScope({ method: "GET", run: async () => {
    expect(readInRequestScope({ key, read })).toBe("admin");
    await runWithRequestReadScope({ method: "POST", run: async () => {
      expect(hasRequestReadScope()).toBe(false);
      expect(readInRequestScope({ key, read })).toBe("admin");
      role = "user";
      expect(readInRequestScope({ key, read })).toBe("user");
    } });
    expect(readInRequestScope({ key, read })).toBe("admin");
  } });
  expect(readInRequestScope({ key, read })).toBe("user");
});

test("an unavailable read stays failed for this invocation and retries on a later request", async () => {
  const key = Symbol();
  const failure = new Error("D1 unavailable");
  const read = vi.fn().mockRejectedValueOnce(failure).mockResolvedValueOnce("recovered");
  await runWithRequestReadScope({ method: "GET", run: async () => {
    await expect(readInRequestScope({ key, read })).rejects.toBe(failure);
    await expect(readInRequestScope({ key, read })).rejects.toBe(failure);
  } });
  await expect(runWithRequestReadScope({ method: "GET", run: () => readInRequestScope({ key, read }) })).resolves.toBe("recovered");
  expect(read).toHaveBeenCalledTimes(2);
});
