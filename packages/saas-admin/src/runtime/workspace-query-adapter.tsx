"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
import { useLocation, useNavigate } from "react-router";
import { unstable_createAdapterProvider as createAdapterProvider, type unstable_AdapterInterface as AdapterInterface } from "nuqs/adapters/custom";

const QUERY_CHANGE_EVENT = "cms-workspace-query-change";

/** Preserve existing Admin screens' shallow queries; editing workspaces select router navigation. */
export const WorkspaceQueryAdapter = createAdapterProvider(useWorkspaceAdapter);

export function useWorkspaceSearchParams() {
  useLocation();
  const search = useSyncExternalStore(subscribeToQuery, readQuery, () => "");
  return useMemo(() => new URLSearchParams(search), [search]);
}

function useWorkspaceAdapter(): AdapterInterface {
  const searchParams = useWorkspaceSearchParams();
  const navigate = useNavigate();
  const updateUrl = useCallback<AdapterInterface["updateUrl"]>((search, options) => {
    const url = new URL(window.location.href);
    url.search = search.toString();
    if (!options.shallow) {
      return navigate({ search: url.search, hash: url.hash }, {
        replace: options.history === "replace", preventScrollReset: !options.scroll,
      });
    }
    window.history[options.history === "push" ? "pushState" : "replaceState"](window.history.state, "", url);
    window.dispatchEvent(new Event(QUERY_CHANGE_EVENT));
    if (options.scroll) {
      window.scrollTo(0, 0);
    }
  }, [navigate]);
  return { searchParams, updateUrl, autoResetQueueOnUpdate: false };
}

function readQuery() {
  return window.location.search;
}

function subscribeToQuery(notify: () => void) {
  window.addEventListener("popstate", notify);
  window.addEventListener(QUERY_CHANGE_EVENT, notify);
  return () => {
    window.removeEventListener("popstate", notify);
    window.removeEventListener(QUERY_CHANGE_EVENT, notify);
  };
}
