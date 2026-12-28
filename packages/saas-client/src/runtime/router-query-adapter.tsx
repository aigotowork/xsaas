"use client";

import { useCallback, useMemo } from "react";
import { useLocation, useNavigate } from "react-router";
import { unstable_createAdapterProvider as createAdapterProvider, type unstable_AdapterInterface as AdapterInterface } from "nuqs/adapters/custom";

/** Query navigation uses the owning router so blockers and back/forward share its history index. */
export const RouterQueryAdapter = createAdapterProvider(useRouterAdapter);

function useRouterAdapter(): AdapterInterface {
  const location = useLocation();
  const navigate = useNavigate();
  const searchParams = useMemo(() => new URLSearchParams(location.search), [location.search]);
  const updateUrl = useCallback<AdapterInterface["updateUrl"]>(async (search, options) => {
    await navigate({ pathname: location.pathname, search: search.toString(), hash: location.hash }, {
      replace: options.history === "replace", state: location.state, preventScrollReset: !options.scroll,
    });
    if (options.scroll) {
      window.scrollTo(0, 0);
    }
  }, [location.pathname, location.hash, location.state, navigate]);
  return { searchParams, updateUrl, autoResetQueueOnUpdate: false };
}
