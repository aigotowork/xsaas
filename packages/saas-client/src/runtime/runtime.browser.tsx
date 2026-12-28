/** @aiPurpose Cover real React request lifetimes across concurrent calls, resets, query changes and unmounts. */
import { createRef, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { AppIntlProvider } from "@xsaas/i18n/provider.tsx";
import { loadCatalog } from "@xsaas/i18n/message-catalogs.ts";
import { DEFAULT_LOCALE, ENABLED_LOCALES } from "@xsaas/app/config/i18n/config.ts";
import { useAction, type HttpActionCallbacks, type HttpActionResult } from "./action";
import { useHttpRead } from "./use-http-read";
import { browserHttpClient, createBrowserHttpAction } from "./browser-http-client";
import { invalidateClientReads } from "./completion";
import { useSessionStore } from "./state/session";
import type { CookieSession } from "@xsaas/saas-server/contracts/types.ts";
import { ClientNavigationProvider, Link } from "./navigation";

let root: Root;
let host: HTMLDivElement;
const messages = await loadCatalog(DEFAULT_LOCALE);

beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  flushSync(() => root.unmount());
  host.remove();
});

function mount(children: ReactNode) {
  flushSync(() => root.render(<AppIntlProvider locale={DEFAULT_LOCALE} messages={messages}>{children}</AppIntlProvider>));
}

test("read feedback retains server correlation and owning phase alongside the localized error", async () => {
  function ReadProbe() {
    const state = useHttpRead({ key: "diagnostic-read", workspaceId: null,
      read: async () => ({ serverError: { code: "INTERNAL_SERVER_ERROR", message: "Read unavailable", requestId: "server-issued", phase: "body" as const } }),
    });
    return <output>{state.error}:{state.requestId}:{state.phase}</output>;
  }
  mount(<ReadProbe />);
  await expect.poll(() => host.textContent).toBe("Read unavailable:server-issued:body");
});

test("a shared navigation link retains its native anchor ref for focus restoration and owned navigation", () => {
  const anchor = createRef<HTMLAnchorElement>();
  const push = vi.fn();
  const navigation = {
    pathname: "/admin/billing/catalog", search: "", push, replace: vi.fn(), refresh: vi.fn(),
    back: vi.fn(), forward: vi.fn(), ownsPath: () => true,
  };
  mount(<ClientNavigationProvider navigation={navigation}>
    <Link ref={anchor} href="/admin/billing/catalog/products/fixture">Catalog entry</Link>
  </ClientNavigationProvider>);
  expect(anchor.current).toBeInstanceOf(HTMLAnchorElement);
  anchor.current!.focus({ preventScroll: true });
  expect(document.activeElement).toBe(anchor.current);
  expect(anchor.current!.dataset.clientWorkspaceLink).toBe("true");
  anchor.current!.click();
  expect(push).toHaveBeenCalledExactlyOnceWith("/admin/billing/catalog/products/fixture");
});

test("only the latest invocation publishes feedback; reset suppresses late completion", async () => {
  const first = Promise.withResolvers<HttpActionResult<string>>();
  const second = Promise.withResolvers<HttpActionResult<string>>();
  const third = Promise.withResolvers<HttpActionResult<string>>();
  const action = vi.fn<(input: string) => Promise<HttpActionResult<string>>>()
    .mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise).mockReturnValueOnce(third.promise);
  const callbacks = { onSuccess: vi.fn(), onSettled: vi.fn() } satisfies HttpActionCallbacks<string, string>;
  let controls: ReturnType<typeof useAction<string, string>> | undefined;
  function ActionProbe() {
    controls = useAction(action, callbacks);
    return <output>{controls.status}:{controls.result.data}</output>;
  }
  mount(<ActionProbe />);
  const a = controls!.executeAsync("first");
  const b = controls!.executeAsync("second");
  second.resolve({ data: "new" });
  await b;
  first.resolve({ data: "old" });
  await a;
  await expect.poll(() => host.textContent).toBe("hasSucceeded:new");
  expect(callbacks.onSuccess).toHaveBeenCalledExactlyOnceWith({ input: "second", data: "new" });
  expect(callbacks.onSettled).toHaveBeenCalledTimes(1);
  const c = controls!.executeAsync("third");
  flushSync(() => controls!.reset());
  third.resolve({ data: "obsolete" });
  await c;
  expect(host.textContent).toBe("idle:");
  expect(callbacks.onSuccess).toHaveBeenCalledTimes(1);
});

test("validation and network refusals use the error lifecycle and unmounted calls publish no feedback", async () => {
  const pending = Promise.withResolvers<HttpActionResult<string>>();
  const action = vi.fn<(input: string) => Promise<HttpActionResult<string>>>()
    .mockResolvedValueOnce({ validationErrors: { field: ["invalid"] } })
    .mockRejectedValueOnce(new Error("offline"))
    .mockReturnValueOnce(pending.promise);
  const callbacks = { onError: vi.fn(), onSuccess: vi.fn() };
  let execute: ((input: string) => Promise<HttpActionResult<string>>) | undefined;
  function ActionProbe() {
    const state = useAction(action, callbacks);
    execute = state.executeAsync;
    return <output>{state.status}</output>;
  }
  mount(<ActionProbe />);
  await execute!("invalid");
  await execute!("network");
  expect(callbacks.onError).toHaveBeenCalledTimes(2);
  expect(callbacks.onError.mock.calls[1][0].error.serverError.code).toBe("NETWORK_ERROR");
  const completion = execute!("unmount");
  mount(null);
  pending.resolve({ data: "late" });
  await completion;
  expect(callbacks.onSuccess).not.toHaveBeenCalled();
});

test("query transitions hide old data immediately and discard older responses; refresh reissues the current read", async () => {
  const old = Promise.withResolvers<HttpActionResult<string>>();
  const current = Promise.withResolvers<HttpActionResult<string>>();
  const refreshed = Promise.withResolvers<HttpActionResult<string>>();
  const read = vi.fn<() => Promise<HttpActionResult<string>>>()
    .mockReturnValueOnce(old.promise).mockReturnValueOnce(current.promise).mockReturnValueOnce(refreshed.promise)
    .mockImplementation(() => new Promise(() => {}));
  const observations: string[] = [];
  function ReadProbe({ query }: { query: string }) {
    const state = useHttpRead({ key: query, workspaceId: null, read });
    const text = state.isLoading ? "loading" : state.error ?? state.data ?? "empty";
    observations.push(`${query}:${text}`);
    return <output>{text}</output>;
  }
  mount(<ReadProbe query="old" />);
  await expect.poll(() => read.mock.calls.length).toBe(1);
  mount(<ReadProbe query="current" />);
  await expect.poll(() => read.mock.calls.length).toBe(2);
  current.resolve({ data: "authorized" });
  await expect.poll(() => host.textContent).toBe("authorized");
  old.resolve({ data: "stale-tenant" });
  await old.promise;
  expect(observations).not.toContain("current:stale-tenant");
  flushSync(invalidateClientReads);
  expect(host.textContent).toBe("loading");
  await expect.poll(() => read.mock.calls.length).toBe(3);
  refreshed.resolve({ data: "fresh" });
  await expect.poll(() => host.textContent).toBe("fresh");
  mount(<ReadProbe query="another-tenant" />);
  expect(observations.findLast((item) => item.startsWith("another-tenant:"))).toBe("another-tenant:loading");
});

test("same-user session changes, workspace, locale, completion and unmount abort actual reads and reject late commits", async () => {
  const session: CookieSession = {
    kind: "cookie", id: "first-session", userId: "same-user", createdAt: 0, expiresAt: Date.now() + 60_000,
    teams: [], user: { id: "same-user", email: "reader@example.test", firstName: null, lastName: null, avatar: null,
      role: "user", emailVerified: true, emailVerifiedAt: null, preferredLocale: null,
      createdAt: new Date(0), updatedAt: new Date(0), bannedAt: null },
  };
  useSessionStore.getState().setSession(session);
  const calls: { signal: AbortSignal; result: ReturnType<typeof Promise.withResolvers<HttpActionResult<string>>> }[] = [];
  function ReadProbe({ workspaceId }: { workspaceId: string }) {
    const state = useHttpRead({ key: "same-query", workspaceId, read: ({ signal }) => {
      const result = Promise.withResolvers<HttpActionResult<string>>();
      calls.push({ signal, result });
      return result.promise;
    } });
    return <output>{state.isLoading ? "loading" : state.data}</output>;
  }
  mount(<ReadProbe workspaceId="left" />);
  await expect.poll(() => calls.length).toBe(1);
  const revision = useSessionStore.getState().sessionRevision;
  flushSync(() => useSessionStore.getState().setSession({ ...session, expiresAt: session.expiresAt + 60_000,
    user: { ...session.user, firstName: "Refreshed profile" } }));
  expect(useSessionStore.getState().sessionRevision).toBe(revision + 1);
  expect(calls[0].signal.aborted).toBe(false);
  expect(calls).toHaveLength(1);
  flushSync(() => useSessionStore.getState().setSession({ ...session, id: "second-session" }));
  expect(calls[0].signal.aborted).toBe(true);
  await expect.poll(() => calls.length).toBe(2);
  calls[0].result.resolve({ data: "old private data" });
  await calls[0].result.promise;
  expect(host.textContent).toBe("loading");
  mount(<ReadProbe workspaceId="right" />);
  expect(calls[1].signal.aborted).toBe(true);
  await expect.poll(() => calls.length).toBe(3);
  flushSync(invalidateClientReads);
  expect(calls[2].signal.aborted).toBe(true);
  await expect.poll(() => calls.length).toBe(4);
  calls[3].result.resolve({ data: "current workspace" });
  await expect.poll(() => host.textContent).toBe("current workspace");
  flushSync(() => useSessionStore.getState().setSession({ ...session, id: "second-session" }));
  expect(calls[3].signal.aborted).toBe(false);
  expect(calls).toHaveLength(4);
  expect(host.textContent).toBe("current workspace");
  const alternate = ENABLED_LOCALES.find((locale) => locale !== DEFAULT_LOCALE);
  if (alternate) {
    const catalog = await loadCatalog(alternate);
    flushSync(() => root.render(<AppIntlProvider locale={alternate} messages={catalog}><ReadProbe workspaceId="right" /></AppIntlProvider>));
    expect(calls[3].signal.aborted).toBe(true);
    expect(host.textContent).toBe("loading");
    await expect.poll(() => calls.length).toBe(5);
  }
  mount(null);
  expect(calls.at(-1)?.signal.aborted).toBe(true);
  useSessionStore.getState().clearSession();
});

test("read lifetime reaches the native HTTP Request passed to fetch", async () => {
  const started = Promise.withResolvers<AbortSignal>();
  const transport = vi.spyOn(globalThis, "fetch").mockImplementation((input) => {
    if (!(input instanceof Request)) {
      throw new Error("Native HTTP must construct its Request");
    }
    started.resolve(input.signal);
    return new Promise<Response>((_resolve, reject) => {
      input.signal.addEventListener("abort", () => reject(input.signal.reason), { once: true });
    });
  });
  const action = createBrowserHttpAction({ call: browserHttpClient.getBrowserSession });
  function ReadProbe() {
    const state = useHttpRead({ key: "native-session", workspaceId: null, read: (options) => action({}, options) });
    return <output>{String(state.isLoading)}</output>;
  }
  try {
    mount(<ReadProbe />);
    const signal = await started.promise;
    expect(signal.aborted).toBe(false);
    mount(null);
    expect(signal.aborted).toBe(true);
    expect(transport).toHaveBeenCalledTimes(1);
  } finally {
    transport.mockRestore();
  }
});
