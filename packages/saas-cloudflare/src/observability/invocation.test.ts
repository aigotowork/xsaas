import { afterEach, expect, test, vi } from "vitest";
import { currentInvocationDiagnostic, identifyInvocation, invocationServerTiming, markInvocationPhase, reportInvocationFault, runWithInvocationDiagnostics } from "./invocation";

vi.mock("server-only", () => ({}));

afterEach(() => vi.restoreAllMocks());

test("overlapping invocations retain independent scalar identity, phase and one fault record", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const first = Promise.withResolvers<void>();
  const second = Promise.withResolvers<void>();
  const failure = new Error("native resource failure");
  const a = runWithInvocationDiagnostics(async () => {
    identifyInvocation({ operationId: "readFirst" });
    markInvocationPhase("body");
    const before = currentInvocationDiagnostic();
    first.resolve();
    await second.promise;
    expect(currentInvocationDiagnostic()).toEqual(before);
    reportInvocationFault({ error: failure });
    reportInvocationFault({ error: failure });
    return before;
  });
  await first.promise;
  const b = runWithInvocationDiagnostics(() => {
    markInvocationPhase("provider");
    const before = currentInvocationDiagnostic();
    expect(runWithInvocationDiagnostics(currentInvocationDiagnostic)).toEqual(before);
    reportInvocationFault({ error: failure });
    second.resolve();
    return before;
  });
  expect((await a)?.requestId).not.toBe(b?.requestId);
  expect(log).toHaveBeenCalledTimes(2);
  const records = log.mock.calls.map(([, record]) => JSON.parse(String(record)));
  expect(records).toEqual(expect.arrayContaining([
    expect.objectContaining({ phase: "body", operationId: "readFirst", stack: expect.stringContaining("invocation.test.ts") }),
    expect.objectContaining({ phase: "provider", requestId: b?.requestId }),
  ]));
  expect(currentInvocationDiagnostic()).toBeUndefined();
});

test("normal phases stay silent and cancellation does not consume the fault record", () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  runWithInvocationDiagnostics(() => {
    markInvocationPhase("decode");
    expect(invocationServerTiming()).toMatch(/^app_dispatch;dur=\d+\.\d, app_decode;dur=\d+\.\d$/);
    reportInvocationFault({ error: new DOMException("cancelled", "AbortError") });
    expect(log).not.toHaveBeenCalled();
    reportInvocationFault({ error: Object.assign(new Error("fault"), { input: "secret-input", cause: { password: "secret-password" } }) });
  });
  expect(log).toHaveBeenCalledOnce();
  expect(JSON.stringify(log.mock.calls)).not.toMatch(/secret-input|secret-password/);
});

test("fault log retains the original code frame without the error message, URL or query values", () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const error = new Error("input=secret-input");
  error.stack = "Error: input=secret-input\n    at read (https://private-host.test/worker.js?secret=private-query:11:3)";
  runWithInvocationDiagnostics(() => reportInvocationFault({ error }));
  const record = JSON.parse(String(log.mock.calls[0][1]));
  expect(record.stack).toBe("    at read (/worker.js:11:3)");
  expect(JSON.stringify(log.mock.calls)).not.toMatch(/secret-input|private-host|private-query/);
});
