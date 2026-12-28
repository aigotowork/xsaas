/** @aiPurpose Verify session refresh distinguishes valid anonymous responses from failed native HTTP reads. */
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { useSessionStore } from "@xsaas/saas-client/runtime/state/session.ts";
import type { SessionValidationResult } from "@xsaas/saas-server/contracts/types.ts";

const initialState = useSessionStore.getInitialState();
const SESSION = {
  kind: "cookie",
  id: "session-fixture",
  userId: "user-fixture",
  createdAt: 0,
  expiresAt: 60_000,
  user: {
    id: "user-fixture",
    email: "user@example.test",
    firstName: null,
    lastName: null,
    role: "user",
    emailVerified: true,
    emailVerifiedAt: null,
    avatar: null,
    preferredLocale: null,
    bannedAt: null,
    createdAt: new Date(0),
    updatedAt: new Date(0),
  },
} satisfies SessionValidationResult;

const refreshMock = vi.hoisted(() => vi.fn());
vi.mock("react", async (importOriginal) => ({
  ...await importOriginal<typeof import("react")>(),
  useCallback: (callback: unknown) => callback,
}));

vi.mock("@xsaas/saas-client/runtime/navigation.tsx", () => ({
  useRouter: () => ({
    refresh: refreshMock,
  }),
}));

const { useFetchSession } = await import("./use-fetch-session");

describe("useFetchSession", () => {
  beforeEach(() => {
    vi.stubGlobal("location", { origin: "https://browser.example.test" });
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  afterEach(() => {
    useSessionStore.getState().clearSession();
    useSessionStore.setState(initialState, true);
    vi.restoreAllMocks();
    vi.clearAllMocks();
    vi.unstubAllGlobals();
    Reflect.deleteProperty(globalThis, "document");
  });

  test("skips anonymous initial session fetch when no session cookie exists", async () => {
    Object.defineProperty(globalThis, "document", {
      configurable: true,
      value: {
        cookie: "",
      },
    });

    const fetchMock = vi.fn(async () => new Response(JSON.stringify({
      session: null,
    })));

    vi.stubGlobal("fetch", fetchMock);

    const fetchSession = useFetchSession();

    await fetchSession({ reason: "initial" });

    expect(fetchMock).not.toHaveBeenCalled();
    expect(useSessionStore.getState()).toMatchObject({
      session: null,
      isLoading: false,
    });
  });

  test("loads the cookie projection through the typed native GET client", async () => {
    const fetchMock = vi.fn(async () => Response.json({ session: SESSION }));
    vi.stubGlobal("fetch", fetchMock);

    await useFetchSession()({ reason: "manual" });

    expect(fetchMock).toHaveBeenCalledWith(
      expect.objectContaining({ method: "GET", url: `${globalThis.location.origin}/api/get-session` }),
      expect.objectContaining({ cache: "no-store", credentials: "same-origin" }),
    );
    expect(useSessionStore.getState()).toMatchObject({ session: SESSION, isLoading: false });
    expect(refreshMock).not.toHaveBeenCalled();
  });

  test.each(["before", "during"] as const)("optional no-hint initial sync %s required workspace bootstrap cannot cancel it", async (ordering) => {
    vi.stubGlobal("document", { cookie: "" });
    const fetchSession = useFetchSession();
    if (ordering === "before") {
      await fetchSession({ reason: "initial" });
      expect(useSessionStore.getState().lastFetched).not.toBeNull();
    }
    const pending = pendingResponse();
    const required = fetchSession({ reason: "workspace" });
    const signal = await pending.started.promise;
    const revision = useSessionStore.getState().sessionRevision;
    const optional = fetchSession({ reason: "initial" });
    expect(signal.aborted).toBe(false);
    expect(useSessionStore.getState().sessionRevision).toBe(revision);
    expect(useSessionStore.getState().isLoading).toBe(true);
    pending.response.resolve(Response.json({ session: SESSION }));
    await Promise.all([required, optional]);
    expect(pending.fetchMock).toHaveBeenCalledOnce();
    expect(useSessionStore.getState()).toMatchObject({ session: SESSION, hasHydratedSessionFromServer: false, isLoading: false });
  });

  test.each(["focus", "visibility"] as const)("HTTP-loaded no-hint identity retains passive errors and detects revocation on %s", async (reason) => {
    vi.stubGlobal("document", { cookie: "" });
    const fetchMock = vi.fn(async () => Response.json({ session: SESSION }));
    vi.stubGlobal("fetch", fetchMock);
    const fetchSession = useFetchSession();
    await fetchSession({ reason: "workspace" });
    const lastFetched = useSessionStore.getState().lastFetched;
    fetchMock.mockRejectedValueOnce(new TypeError("Disconnected"));
    await fetchSession({ reason });
    expect(useSessionStore.getState()).toMatchObject({ session: SESSION, isLoading: false, lastFetched, hasHydratedSessionFromServer: false });
    fetchMock.mockResolvedValueOnce(Response.json({ session: null }));
    await fetchSession({ reason });
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(useSessionStore.getState().session).toBeNull();
    expect(refreshMock).toHaveBeenCalledOnce();
  });

  test("a required workspace read joins a passive read with required failure semantics", async () => {
    vi.stubGlobal("document", { cookie: "" });
    useSessionStore.getState().setSession(SESSION);
    const pending = pendingResponse();
    const passive = useFetchSession()({ reason: "focus" });
    await pending.started.promise;
    const required = useFetchSession()({ reason: "workspace" });
    expect(useSessionStore.getState().isLoading).toBe(true);
    pending.response.reject(new TypeError("Disconnected"));
    await Promise.all([passive, required]);
    expect(pending.fetchMock).toHaveBeenCalledOnce();
    expect(useSessionStore.getState()).toMatchObject({ session: null, isLoading: false });
  });

  test("an invalidated required bootstrap cannot restore a logged-out identity", async () => {
    vi.stubGlobal("document", { cookie: "" });
    const pending = pendingResponse();
    const required = useFetchSession()({ reason: "workspace" });
    const signal = await pending.started.promise;
    useSessionStore.getState().clearSession();
    pending.response.resolve(Response.json({ session: SESSION }));
    await required;
    expect(signal.aborted).toBe(true);
    expect(useSessionStore.getState()).toMatchObject({ session: null, isLoading: false, lastFetched: null });
  });

  test.each(["success", "failure"] as const)("acknowledged sign-out cancels an older %s and suppresses every read until a signed identity returns", async (outcome) => {
    hydrateSession();
    const pending = pendingResponse();
    const fetchSession = useFetchSession();
    const older = fetchSession({ reason: "workspace" });
    const signal = await pending.started.promise;
    useSessionStore.getState().clearSession({ reason: "sign-out" });
    const exited = useSessionStore.getState();
    expect(signal.aborted).toBe(true);
    await Promise.all((["initial", "workspace", "focus", "visibility", "manual", "mutation"] as const).map((reason) => fetchSession({ reason })));
    expect(pending.fetchMock).toHaveBeenCalledOnce();
    expect(useSessionStore.getState()).toBe(exited);

    if (outcome === "success") {
      pending.response.resolve(Response.json({ session: SESSION }));
    } else {
      pending.response.reject(new TypeError("Obsolete response failed"));
    }
    await older;
    expect(useSessionStore.getState()).toBe(exited);
    expect(exited).toMatchObject({ session: null, sessionExit: "sign-out", isLoading: false });
    expect(refreshMock).not.toHaveBeenCalled();

    hydrateSession();
    pending.fetchMock.mockResolvedValueOnce(Response.json({ session: SESSION }));
    await fetchSession({ reason: "workspace" });
    expect(pending.fetchMock).toHaveBeenCalledTimes(2);
    expect(useSessionStore.getState()).toMatchObject({ session: SESSION, sessionExit: null });
  });

  test("keeps a live session when its workspace still references a retired plan", async () => {
    const session = {
      ...SESSION,
      teams: [{
        id: "team-fixture", kind: "shared", name: "Workspace", slug: "workspace",
        role: { id: "role-fixture", name: "Member", isSystemRole: false }, permissions: ["read"],
        planId: "retired-plan", subscriptionStatus: "active",
      }],
    };
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ session })));

    await useFetchSession()({ reason: "manual" });

    expect(useSessionStore.getState()).toMatchObject({ session, isLoading: false });
  });

  test("clears a hydrated identity and refreshes the route for a valid anonymous response", async () => {
    hydrateSession();
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ session: null })));

    await useFetchSession()({ reason: "focus" });

    expect(useSessionStore.getState()).toMatchObject({ session: null, isLoading: false });
    expect(refreshMock).toHaveBeenCalledOnce();
  });

  test.each([429, 503])("retains a hydrated identity on passive HTTP %s failure", async (status) => {
    hydrateSession();
    const lastFetched = useSessionStore.getState().lastFetched;
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ code: "SERVICE_UNAVAILABLE" }, { status })));

    await useFetchSession()({ reason: "visibility" });

    expect(useSessionStore.getState()).toMatchObject({ session: SESSION, isLoading: false, lastFetched });
    expect(refreshMock).not.toHaveBeenCalled();
  });

  test("retains the current identity on a passive network failure", async () => {
    hydrateSession();
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Network unavailable")));

    await useFetchSession()({ reason: "focus" });

    expect(useSessionStore.getState()).toMatchObject({ session: SESSION, isLoading: false });
    expect(refreshMock).not.toHaveBeenCalled();
  });

  test("retains the current identity when a successful HTTP response lacks a valid session projection", async () => {
    hydrateSession();
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ error: "unavailable" })));

    await useFetchSession()({ reason: "focus" });

    expect(useSessionStore.getState()).toMatchObject({ session: SESSION, isLoading: false });
    expect(refreshMock).not.toHaveBeenCalled();
  });

  test("retains the existing explicit refresh failure policy", async () => {
    hydrateSession();
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ code: "SERVICE_UNAVAILABLE" }, { status: 503 })));

    await useFetchSession()({ reason: "manual" });

    expect(useSessionStore.getState()).toMatchObject({ session: null, isLoading: false, lastFetched: null });
    expect(refreshMock).not.toHaveBeenCalled();
  });

  test("uses authoritative hydration without a duplicate initial read", async () => {
    hydrateSession();
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    await useFetchSession()({ reason: "initial" });

    expect(fetchMock).not.toHaveBeenCalled();
    expect(useSessionStore.getState()).toMatchObject({ session: SESSION, isLoading: false });
  });

  test("merges overlapping bootstrap, focus and visibility reads across hook consumers", async () => {
    const pending = pendingResponse();
    const first = useFetchSession()({ reason: "initial" });
    await pending.started.promise;
    const second = useFetchSession()({ reason: "focus" });
    const third = useFetchSession()({ reason: "visibility" });
    expect(pending.fetchMock).toHaveBeenCalledOnce();

    pending.response.resolve(Response.json({ session: SESSION }));
    await Promise.all([first, second, third]);
    expect(useSessionStore.getState().session).toEqual(SESSION);
  });

  test("checks revocation again after a coalesced passive read settles", async () => {
    hydrateSession();
    const pending = pendingResponse();
    const first = useFetchSession()({ reason: "focus" });
    await pending.started.promise;
    const second = useFetchSession()({ reason: "visibility" });
    expect(useSessionStore.getState().isLoading).toBe(false);
    pending.response.resolve(Response.json({ session: SESSION }));
    await Promise.all([first, second]);

    pending.fetchMock.mockImplementation(async () => Response.json({ session: null }));
    await useFetchSession()({ reason: "focus" });
    expect(pending.fetchMock).toHaveBeenCalledTimes(2);
    expect(useSessionStore.getState().session).toBeNull();
    expect(refreshMock).toHaveBeenCalledOnce();
  });

  test("refreshes a revoked boundary only once for overlapping passive consumers", async () => {
    hydrateSession();
    const pending = pendingResponse();
    const first = useFetchSession()({ reason: "focus" });
    await pending.started.promise;
    const second = useFetchSession()({ reason: "visibility" });
    pending.response.resolve(Response.json({ session: null }));
    await Promise.all([first, second]);
    expect(refreshMock).toHaveBeenCalledOnce();
  });

  test.each(["manual", "mutation"] as const)("%s supersedes an earlier passive read", async (reason) => {
    hydrateSession();
    const pending = pendingResponse();
    const older = useFetchSession()({ reason: "focus" });
    const signal = await pending.started.promise;
    const changed = { ...SESSION, user: { ...SESSION.user, firstName: "Changed" } };
    pending.fetchMock.mockImplementation(async () => Response.json({ session: changed }));

    await useFetchSession()({ reason });
    expect(signal.aborted).toBe(true);
    expect(useSessionStore.getState().session).toEqual(changed);
    pending.response.resolve(Response.json({ session: SESSION }));
    await older;
    expect(useSessionStore.getState().session).toEqual(changed);
    expect(pending.fetchMock).toHaveBeenCalledTimes(2);
  });

  test.each(["hydrate", "logout", "identity", "team"] as const)("%s rejects late success and failure from an obsolete read", async (transition) => {
    for (const outcome of ["success", "failure"]) {
      hydrateSession();
      const pending = pendingResponse();
      const older = useFetchSession()({ reason: "manual" });
      const signal = await pending.started.promise;
      const state = useSessionStore.getState();
      switch (transition) {
        case "hydrate":
          state.hydrateSessionFromServer({ ...SESSION, user: { ...SESSION.user, firstName: "Server" } });
          break;
        case "logout":
          state.clearSession();
          break;
        case "identity":
          state.setSession({ ...SESSION, id: "other-session", userId: "other-user", user: { ...SESSION.user, id: "other-user" } });
          break;
        case "team":
          state.setSelectedTeam("other-team");
          break;
      }
      const accepted = useSessionStore.getState();
      expect(signal.aborted).toBe(true);
      if (outcome === "success") {
        pending.response.resolve(Response.json({ session: null }));
      } else {
        pending.response.reject(new TypeError("Obsolete response failed"));
      }
      await older;
      expect(useSessionStore.getState()).toBe(accepted);
      expect(accepted.isLoading).toBe(false);
      expect(refreshMock).not.toHaveBeenCalled();
    }
  });
});

function hydrateSession() {
  useSessionStore.getState().hydrateSessionFromServer(SESSION);
}

function pendingResponse() {
  const response = Promise.withResolvers<Response>();
  const started = Promise.withResolvers<AbortSignal>();
  const fetchMock = vi.fn((request: Request, init?: RequestInit) => {
    started.resolve(init?.signal ?? request.signal);
    return response.promise;
  });
  vi.stubGlobal("fetch", fetchMock);
  return { response, started, fetchMock };
}
