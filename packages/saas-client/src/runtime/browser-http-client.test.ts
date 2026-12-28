import { ORPCError, type Client, type ClientRest } from "@orpc/client";
import { StandardRPCJsonSerializer, StandardRPCSerializer } from "@orpc/client/standard";
import { oc } from "@orpc/contract";
import { afterEach, expect, expectTypeOf, test, vi } from "vitest";
import { DEFAULT_LOCALE, ENABLED_LOCALES, LOCALE_HEADER_NAME } from "@xsaas/app/config/i18n/config.ts";
import * as messageCatalogs from "@xsaas/i18n/message-catalogs.ts";
import type { ActionErrorMessageKey } from "@xsaas/saas-server/contracts/action-error.ts";
import { BROWSER_RPC_BASE_PATH } from "@xsaas/saas-server/contracts/browser-http.ts";
import { browserRpcSerialization } from "@xsaas/saas-server/contracts/browser-rpc-serialization.ts";
import { z } from "@xsaas/saas-server/contracts/validation.ts";
import { createBrowserHttpAction, createBrowserRpcClient } from "./browser-http-client";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

test("Action adaptation preserves native required context, optional input and every option", async () => {
  const call = vi.fn<Client<{ tenant: string }, undefined, undefined, never>>(async () => undefined);
  const action = createBrowserHttpAction({ call });
  expectTypeOf<Parameters<typeof action>>().toEqualTypeOf<ClientRest<{ tenant: string }, undefined>>();
  const controller = new AbortController();
  const options = { context: { tenant: "current" }, signal: controller.signal, lastEventId: "resume" };
  expect(await action(undefined, options)).toEqual({ data: undefined });
  expect(call).toHaveBeenCalledExactlyOnceWith(undefined, options);
});

test("an aborted read propagates arbitrary reasons and cannot project a late success", async () => {
  const controller = new AbortController();
  const pending = Promise.withResolvers<string>();
  const call = vi.fn<Client<Record<never, never>, string, string, never>>(() => pending.promise);
  const action = createBrowserHttpAction({ call });
  const completion = action("query", { signal: controller.signal });
  const reason = { superseded: "identity" };
  controller.abort(reason);
  pending.resolve("old private result");
  await expect(completion).rejects.toBe(reason);
  await expect(action("already aborted", { signal: controller.signal })).rejects.toBe(reason);
  expect(call).toHaveBeenCalledTimes(1);
});

test("abort during asynchronous reason projection cannot turn cancellation into a refusal", async () => {
  const controller = new AbortController();
  const loading = Promise.withResolvers<messageCatalogs.MessageTree>();
  vi.spyOn(messageCatalogs, "loadMessageNamespaces").mockReturnValueOnce(loading.promise);
  const action = createBrowserHttpAction({ call: async (__input: void) => {
    throw new ORPCError("FORBIDDEN", { data: { reason: "Client.Errors.notAuthorized" } });
  } });
  const completion = action(undefined, { signal: controller.signal });
  await Promise.resolve();
  const reason = new Error("new session");
  controller.abort(reason);
  loading.resolve({});
  await expect(completion).rejects.toBe(reason);
});

test.each(ENABLED_LOCALES)("one native RPC client reads the current %s page locale on every call", async (locale) => {
  const location = { origin: "https://app.example", pathname: `/${locale}/sign-up` };
  vi.stubGlobal("location", location);
  const codec = new StandardRPCSerializer(new StandardRPCJsonSerializer(browserRpcSerialization));
  const requests: Request[] = [];
  const fetchRpc = vi.fn(async (request: Request, init?: RequestInit) => {
    requests.push(request);
    expect(init).toMatchObject({ redirect: "manual", cache: "no-store", credentials: "same-origin" });
    return new Response(JSON.stringify(codec.serialize({ accepted: true })), { headers: { "content-type": "application/json" } });
  });
  vi.stubGlobal("fetch", fetchRpc);
  const contract = { send: oc.input(z.object({ requestKey: z.string().max(128) })).output(z.object({ accepted: z.literal(true) })) };
  const client = createBrowserRpcClient({ contract });
  const command = { requestKey: "Original-Replay-Key " };
  const controller = new AbortController();
  expect(await client.send(command, { signal: controller.signal })).toStrictEqual({ accepted: true });
  location.pathname = "/sign-up";
  expect(await client.send(command, { signal: controller.signal })).toStrictEqual({ accepted: true });
  expect(fetchRpc).toHaveBeenCalledTimes(2);
  expect(requests.map((request) => request.headers.get(LOCALE_HEADER_NAME))).toEqual([locale, DEFAULT_LOCALE]);
  for (const request of requests) {
    expect(request.url).toBe(`${location.origin}${BROWSER_RPC_BASE_PATH}/send`);
    expect(request.method).toBe("POST");
    expect(request.headers.get("content-type")).toBe("application/json");
    expect(request.headers.has("authorization")).toBe(false);
    expect(codec.deserialize(await request.json())).toStrictEqual(command);
    expect(request.signal.aborted).toBe(false);
  }
  controller.abort();
  expect(requests.every((request) => request.signal.aborted)).toBe(true);
});

test("the locale header preserves native multipart files, explicit undefined and cancellation", async () => {
  vi.stubGlobal("location", { origin: "https://app.example", pathname: `/${DEFAULT_LOCALE}/upload` });
  const codec = new StandardRPCSerializer(new StandardRPCJsonSerializer(browserRpcSerialization));
  const input = z.object({ requestKey: z.string().max(128), file: z.file(), present: z.undefined() });
  const bytes = new Uint8Array([0xff, 0x00, 0x80, 0xd8]);
  const command = { requestKey: "Keep-File-Key ", file: new File([bytes], "opaque.bin", { type: "application/octet-stream" }), present: undefined };
  const controller = new AbortController();
  const fetchRpc = vi.fn(async (request: Request, init?: RequestInit) => {
    expect(request.headers.get(LOCALE_HEADER_NAME)).toBe(DEFAULT_LOCALE);
    expect(request.headers.get("content-type")).toMatch(/^multipart\/form-data; boundary=/);
    expect(init).toMatchObject({ cache: "no-store", credentials: "same-origin" });
    const decoded = input.parse(codec.deserialize(await request.formData()));
    expect(decoded).toStrictEqual({ ...command, file: decoded.file });
    expect(decoded.file.name).toBe(command.file.name);
    expect(decoded.file.type).toBe(command.file.type);
    expect(decoded.file.size).toBe(bytes.byteLength);
    expect(await decoded.file.arrayBuffer()).toEqual(bytes.buffer);
    expect(Number.isFinite(decoded.file.lastModified)).toBe(true);
    expect(request.signal.aborted).toBe(false);
    controller.abort();
    expect(request.signal.aborted).toBe(true);
    throw new DOMException("Canceled", "AbortError");
  });
  vi.stubGlobal("fetch", fetchRpc);
  const client = createBrowserRpcClient({ contract: { upload: oc.input(input).output(z.void()) } });
  await expect(client.upload(command, { signal: controller.signal })).rejects.toMatchObject({ name: "AbortError" });
  expect(fetchRpc).toHaveBeenCalledTimes(1);
});

test("HTTP adapters preserve undefined completion and accepted business refusal payloads", async () => {
  const loadMessages = vi.spyOn(messageCatalogs, "loadMessageNamespaces");
  const completed = createBrowserHttpAction({ call: async (__input: void) => undefined });
  const refused = createBrowserHttpAction({ call: async (requestKey: string) => ({ ok: false, requestKey }) });
  expect(await completed()).toEqual({ data: undefined });
  expect(await refused("keep-original-key")).toEqual({ data: { ok: false, requestKey: "keep-original-key" } });
  expect(loadMessages).not.toHaveBeenCalled();
});

test("typed command failure keeps its stable reason without leaking the server error object", async () => {
  const action = createBrowserHttpAction({ call: async (__input: void) => {
    throw new ORPCError("FORBIDDEN", { message: "Localized refusal", data: { reason: "Client.Errors.notAuthorized", privateSecret: "never-deliver" } });
  } });
  const result = await action();
  // Compare the containing field so expect-type does not expand every catalog key pair.
  expectTypeOf<NonNullable<typeof result.serverError>>().pick("reason").toEqualTypeOf<{ reason?: ActionErrorMessageKey }>();
  expect(result).toEqual({ serverError: { code: "FORBIDDEN", message: "Localized refusal", reason: "Client.Errors.notAuthorized" } });
  expect(JSON.stringify(result)).not.toContain("never-deliver");
});

test("parameterized catalog reasons retain the server's already localized message", async () => {
  const loadMessages = vi.spyOn(messageCatalogs, "loadMessageNamespaces");
  const reason = "Client.Errors.rateLimitExceeded" satisfies ActionErrorMessageKey;
  const action = createBrowserHttpAction({ call: async (__input: void) => {
    throw new ORPCError("TOO_MANY_REQUESTS", { message: "Localized retry interval", data: { reason } });
  } });
  expect(await action()).toEqual({ serverError: { code: "TOO_MANY_REQUESTS", message: "Localized retry interval", reason } });
  expect(loadMessages).toHaveBeenCalledExactlyOnceWith({ locale: DEFAULT_LOCALE, namespaces: [reason] });
});

test.each([
  "Client.Errors.unknownBrowserReason",
  "UnselectedProduct.Errors.denied",
  "Client.Errors",
  "Client.Errors.toString",
  "Client.Errors.__proto__.forgedReason",
])("unrecognized reason %s cannot become typed branching metadata", async (reason) => {
  const action = createBrowserHttpAction({ call: async (__input: { email: string }) => {
    throw new ORPCError("BAD_REQUEST", { message: "Localized invalid input", data: {
      reason, validationIssues: [{ path: ["email"], message: "Localized field error" }],
    } });
  } });
  expect(await action({ email: "invalid" })).toEqual({
    serverError: { code: "BAD_REQUEST", message: "Localized invalid input" },
    validationErrors: { email: { _errors: ["Localized field error"] } },
  });
});

test("namespace, raw-array and inherited string values are not catalog message leaves", async () => {
  const errors: messageCatalogs.MessageTree = { rawList: ["raw item"] };
  Object.setPrototypeOf(errors, { inheritedReason: "Not an authored own message" });
  vi.spyOn(messageCatalogs, "loadMessageNamespaces").mockResolvedValue({ Client: { Errors: errors } });
  for (const reason of ["Client.Errors", "Client.Errors.rawList", "Client.Errors.inheritedReason"]) {
    const action = createBrowserHttpAction({ call: async (__input: void) => {
      throw new ORPCError("FORBIDDEN", { message: "Localized refusal", data: { reason } });
    } });
    expect(await action()).toEqual({ serverError: { code: "FORBIDDEN", message: "Localized refusal" } });
  }
});

test.each([{ reason: null }, { reason: 42 }, { reason: {} }, { reason: [] }, { reason: "x".repeat(513) }])("malformed or oversized reason $reason stays outside the UI error contract", async ({ reason }) => {
  const loadMessages = vi.spyOn(messageCatalogs, "loadMessageNamespaces");
  const action = createBrowserHttpAction({ call: async (__input: void) => {
    throw new ORPCError("FORBIDDEN", { message: "Localized refusal", data: { reason } });
  } });
  expect(await action()).toEqual({ serverError: { code: "FORBIDDEN", message: "Localized refusal" } });
  expect(loadMessages).not.toHaveBeenCalled();
});

test.each([
  { label: "invalid reason with valid fields", data: { reason: 42, validationIssues: [{ path: ["email"], message: "Field feedback" }] } },
  { label: "valid reason with invalid fields", data: { reason: "Client.Errors.invalidInput", validationIssues: [{ path: ["email"], message: 42 }] } },
])("malformed error metadata is rejected as a whole: $label", async ({ data }) => {
  const loadMessages = vi.spyOn(messageCatalogs, "loadMessageNamespaces");
  const action = createBrowserHttpAction({ call: async (__input: void) => {
    throw new ORPCError("BAD_REQUEST", { message: "Localized invalid input", data });
  } });
  expect(await action()).toStrictEqual({ serverError: { code: "BAD_REQUEST", message: "Localized invalid input" } });
  expect(loadMessages).not.toHaveBeenCalled();
});

test("absent field feedback stays distinct from an explicitly empty issue list", async () => {
  const loadMessages = vi.spyOn(messageCatalogs, "loadMessageNamespaces");
  const action = createBrowserHttpAction({ call: async (data: { validationIssues?: [] }) => {
    throw new ORPCError("BAD_REQUEST", { message: "Localized invalid input", data });
  } });
  expect(await action({})).toStrictEqual({ serverError: { code: "BAD_REQUEST", message: "Localized invalid input" } });
  expect(await action({ validationIssues: [] })).toStrictEqual({
    serverError: { code: "BAD_REQUEST", message: "Localized invalid input" },
    validationErrors: {},
  });
  expect(loadMessages).not.toHaveBeenCalled();
});

test("an unavailable reason resource retains original command and field feedback", async () => {
  vi.spyOn(messageCatalogs, "loadMessageNamespaces").mockRejectedValueOnce(new Error("private resource details"));
  const action = createBrowserHttpAction({ call: async (__input: { email: string }) => {
    throw new ORPCError("BAD_REQUEST", { message: "Localized invalid input", data: {
      reason: "Client.Errors.invalidInput", validationIssues: [{ path: ["email"], message: "Localized field error" }],
    } });
  } });
  const result = await action({ email: "invalid-private-input" });
  expect(result).toEqual({
    serverError: { code: "BAD_REQUEST", message: "Localized invalid input" },
    validationErrors: { email: { _errors: ["Localized field error"] } },
  });
  expect(JSON.stringify(result)).not.toMatch(/private resource details|invalid-private-input/);
});

test.each(["Client.Errors.invalidInput", "UnselectedProduct.Errors.denied"])("native problem response validates selected reason %s before UI exposure", async (reason) => {
  vi.stubGlobal("location", { origin: "https://app.example", pathname: "/sign-up" });
  const fetchProblem = vi.fn(async () => new Response(JSON.stringify({
    code: "BAD_REQUEST", detail: "Stable machine detail", message: "Localized invalid input", reason,
    validationIssues: [{ path: ["email"], message: "Localized field error" }], privateSecret: "never-deliver",
  }), { status: 400, headers: { "content-type": "application/problem+json" } }));
  vi.stubGlobal("fetch", fetchProblem);
  const client = createBrowserRpcClient({ contract: { refuse: oc.input(z.object({ email: z.string().max(254) })).output(z.void()) } });
  const action = createBrowserHttpAction({ call: client.refuse });
  const result = await action({ email: "invalid-private-input" });
  expect(result).toEqual({
    serverError: {
      code: "BAD_REQUEST", message: "Localized invalid input",
      ...(reason === "Client.Errors.invalidInput" ? { reason } : {}),
    },
    validationErrors: { email: { _errors: ["Localized field error"] } },
  });
  expect(JSON.stringify(result)).not.toMatch(/never-deliver|invalid-private-input|Stable machine detail/);
  expect(fetchProblem).toHaveBeenCalledTimes(1);
});

test("native field issues retain formatted input keys and array indices for form callbacks", async () => {
  const loadMessages = vi.spyOn(messageCatalogs, "loadMessageNamespaces");
  const action = createBrowserHttpAction({ call: async (__input: { body: { members: Array<{ email: string }> } }) => {
    throw new ORPCError("INPUT_PARSE_ERROR", {
      message: "Check the input.",
      data: { validationIssues: [{ path: ["body", "members", 0, "email"], message: "Use a valid email." }], privateSecret: "never-deliver" },
    });
  } });
  const result = await action({ body: { members: [{ email: "invalid-private-value" }] } });
  expect(result.validationErrors?.body?.members?.[0]?.email?._errors).toEqual(["Use a valid email."]);
  expect(result.serverError).toEqual({ code: "INPUT_PARSE_ERROR", message: "Check the input." });
  expect(JSON.stringify(result)).not.toMatch(/never-deliver|invalid-private-value/);
  expect(loadMessages).not.toHaveBeenCalled();
});

test("field paths cannot mutate the JavaScript object prototype", async () => {
  const action = createBrowserHttpAction({ call: async (__input: void) => {
    throw new ORPCError("INPUT_PARSE_ERROR", {
      data: { validationIssues: [{ path: ["__proto__", "pollutedByValidation"], message: "Invalid value." }] },
    });
  } });
  const result = await action();
  expect(Object.hasOwn(result.validationErrors ?? {}, "__proto__")).toBe(true);
  expect(Object.prototype).not.toHaveProperty("pollutedByValidation");
});

test("an unknown network outcome remains a failed result without replaying the command", async () => {
  const call = vi.fn(async (__input: { requestKey: string }) => {
    throw new TypeError("sensitive upstream connection details");
  });
  const action = createBrowserHttpAction({ call });
  expect(await action({ requestKey: "stable-key" })).toEqual({ serverError: { code: "SERVICE_UNAVAILABLE", message: "" } });
  expect(call).toHaveBeenCalledTimes(1);
});

test("cancellation remains cancellation", async () => {
  const action = createBrowserHttpAction({ call: async (__input: void) => {
    throw new DOMException("Canceled", "AbortError");
  } });
  await expect(action()).rejects.toMatchObject({ name: "AbortError" });
});

test("wire diagnostic survives the native client, Action projection and read feedback without payload logging", async () => {
  vi.stubGlobal("location", { origin: "https://app.example", pathname: "/" });
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({
    code: "INTERNAL_SERVER_ERROR", detail: "An unexpected error occurred.", requestId: "server-issued", phase: "body",
    privatePayload: "must-not-log", stack: "must-not-log",
  }, { status: 500, headers: { "content-type": "application/problem+json", "x-request-id": "server-issued" } })));
  const client = createBrowserRpcClient({ contract: { read: oc.input(z.void()).output(z.void()) } });
  const result = await createBrowserHttpAction({ call: client.read })();
  expect(result.serverError).toMatchObject({ code: "INTERNAL_SERVER_ERROR", requestId: "server-issued", phase: "body" });
  expect(log).toHaveBeenCalledOnce();
  expect(JSON.stringify({ result, logs: log.mock.calls })).not.toContain("must-not-log");
});

test("native fetch failure has a distinct network result and sends the command once", async () => {
  vi.stubGlobal("location", { origin: "https://app.example", pathname: "/" });
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const fetch = vi.fn(async () => { throw new TypeError("private URL or token"); });
  vi.stubGlobal("fetch", fetch);
  const client = createBrowserRpcClient({ contract: { send: oc.input(z.void()).output(z.void()) } });
  expect((await createBrowserHttpAction({ call: client.send })()).serverError?.code).toBe("NETWORK_ERROR");
  expect(fetch).toHaveBeenCalledOnce();
  expect(log).toHaveBeenCalledOnce();
  expect(JSON.stringify(log.mock.calls)).not.toContain("private URL or token");
});
