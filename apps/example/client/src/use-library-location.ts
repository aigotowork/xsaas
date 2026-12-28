"use client";

import { createSerializer, parseAsString, useQueryStates } from "nuqs";
import { useLocation, useNavigate } from "react-router";

const libraryQuery = { workspace: parseAsString, entry: parseAsString, cursor: parseAsString, add: parseAsString };
const serializeLibraryLocation = createSerializer(libraryQuery);

/** Product and Admin retain one shallow URL model through their owning router adapters. */
export function useLibraryLocation() {
  const [location] = useQueryStates(libraryQuery, { shallow: true, history: "push" });
  const current = useLocation();
  const navigateRouter = useNavigate();
  function navigate({ workspace, entry = null, cursor = null, add = null }: { workspace: string; entry?: string | null; cursor?: string | null; add?: string | null }) {
    // Nuqs setters optimistically unmount the draft before a router blocker can refuse navigation.
    return navigateRouter({ pathname: current.pathname, search: serializeLibraryLocation(new URLSearchParams(current.search), { workspace, entry, cursor, add }), hash: current.hash }, { state: current.state, preventScrollReset: true });
  }
  return { location, navigate };
}
