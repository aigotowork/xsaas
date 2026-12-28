/** @aiPurpose Retain native-header, trusted identity and failure-boundary behavior with injected request readers. */
import { expect, it, vi } from "vitest";
import type { AnalyticsRequestDependencies } from "../contracts";
import type { AnalyticsContexts } from "@xsaas/saas-server/modules/analytics/server/index.ts";
import { createAnalyticsRequestAttribution } from "../request-attribution";

vi.mock("server-only", () => ({}));

function harness() {
  const getId = vi.fn<AnalyticsContexts["getId"]>().mockResolvedValue("consented-context");
  const readCookie = vi.fn(async (): Promise<string | null> => "action-context-token");
  const readActionSession = vi.fn<AnalyticsRequestDependencies["readActionSession"]>().mockResolvedValue({ kind: "cookie", userId: "trusted-action-user" });
  const request = createAnalyticsRequestAttribution({ contexts: { getId }, readCookie, readActionSession });
  return { request, getId, readCookie, readActionSession };
}

it("constructs independent readers without acquiring request facts", () => {
  const first = harness();
  const second = harness();
  expect(first.request).not.toBe(second.request);
  expect(first.getId).not.toHaveBeenCalled();
  expect(first.readCookie).not.toHaveBeenCalled();
  expect(first.readActionSession).not.toHaveBeenCalled();
});

it("reads only the native analytics cookie with an explicit trusted user", async () => {
  const h = harness();
  const headers = new Headers({ cookie: "other=ignored; analytics_context=native-context-token; session=private-session" });
  await expect(h.request.readContext({ headers, userId: "native-user" })).resolves.toBe("consented-context");
  expect(h.getId).toHaveBeenCalledWith({ contextToken: "native-context-token", userId: "native-user" });
  expect(h.readCookie).not.toHaveBeenCalled();
  expect(h.readActionSession).not.toHaveBeenCalled();
});

it("preserves an explicitly anonymous native identity without inferring a framework session", async () => {
  const h = harness();
  const headers = new Headers({ cookie: "analytics_context=native-context-token" });
  await expect(h.request.readAccountWorkspaceAttribution({ headers, userId: null })).resolves.toEqual({ sourceSurface: "web", contextId: "consented-context" });
  expect(h.getId).toHaveBeenCalledWith({ contextToken: "native-context-token", userId: null });
  expect(h.readCookie).not.toHaveBeenCalled();
  expect(h.readActionSession).not.toHaveBeenCalled();
});

it("never falls back from missing native cookies to App Router state", async () => {
  const h = harness();
  await expect(h.request.readContext({ headers: new Headers(), userId: null })).resolves.toBeNull();
  expect(h.readCookie).not.toHaveBeenCalled();
  expect(h.readActionSession).not.toHaveBeenCalled();
  expect(h.getId).not.toHaveBeenCalled();
});

it("resolves cookie-only Action attribution with its trusted native session identity", async () => {
  const h = harness();
  await expect(h.request.readActionAttribution()).resolves.toEqual({ sourceSurface: "web", contextId: "consented-context" });
  expect(h.getId).toHaveBeenCalledWith({ contextToken: "action-context-token", userId: "trusted-action-user" });
  expect(h.readCookie).toHaveBeenCalledOnce();
  expect(h.readActionSession).toHaveBeenCalledOnce();
});

it.each([null, "proven-user"])("preserves an explicit Web Action identity: %s", async (userId) => {
  const h = harness();
  await expect(h.request.readAccountWorkspaceAttribution({ userId })).resolves.toEqual({ sourceSurface: "web", contextId: "consented-context" });
  expect(h.getId).toHaveBeenCalledWith({ contextToken: "action-context-token", userId });
  expect(h.readActionSession).not.toHaveBeenCalled();
});

it("does not load a session during explicit cookie attribution without a context token", async () => {
  const h = harness();
  h.readCookie.mockResolvedValue(null);
  await expect(h.request.readContext({ userId: null })).resolves.toBeNull();
  expect(h.readActionSession).not.toHaveBeenCalled();
  expect(h.getId).not.toHaveBeenCalled();
});

it.each(["cookie", "session", "lookup"] as const)("isolates %s failures from successful business operations", async (source) => {
  const h = harness();
  const failure = new Error("private-backend-details");
  if (source === "cookie") {
    h.readCookie.mockRejectedValue(failure);
  } else if (source === "session") {
    h.readActionSession.mockRejectedValue(failure);
  } else {
    h.getId.mockRejectedValue(failure);
  }
  await expect(h.request.readActionAttribution()).resolves.toEqual({ sourceSurface: "web", contextId: null });
});

it("context lookup failure cannot reject native authentication", async () => {
  const h = harness();
  h.getId.mockRejectedValue(new Error("private-backend-details"));
  await expect(h.request.readContext({ headers: new Headers({ cookie: "analytics_context=native-token" }), userId: null })).resolves.toBeNull();
  expect(h.readCookie).not.toHaveBeenCalled();
  expect(h.readActionSession).not.toHaveBeenCalled();
});

it("does not consult framework cookies or attach browser context to a bearer Action", async () => {
  const h = harness();
  h.readActionSession.mockResolvedValue({ kind: "bearer", userId: "machine-user" });
  await expect(h.request.readActionAttribution()).resolves.toEqual({ sourceSurface: "web", contextId: null });
  expect(h.readCookie).not.toHaveBeenCalled();
  expect(h.getId).not.toHaveBeenCalled();
});

it("permits anonymous cookie attribution at the Action boundary", async () => {
  const h = harness();
  h.readActionSession.mockResolvedValue(null);
  await expect(h.request.readActionAttribution()).resolves.toEqual({ sourceSurface: "web", contextId: "consented-context" });
  expect(h.getId).toHaveBeenCalledWith({ contextToken: "action-context-token", userId: null });
});
