import type { AdminRouteContext } from "../composition/contracts";
import { readWithinAdminLifetime } from "./read-lifetime";

/** @aiPurpose Bind a route read to the current identity, locale and navigation lifetime. @aiUsage Forward the provided signal to native HTTP; the latest navigation supersedes an in-flight read for the same query. */
export async function readAdminRoute<Data>({ context, key, request, read }: {
  context: AdminRouteContext;
  key: readonly unknown[];
  request: Request;
  read: (signal: AbortSignal) => Promise<Data>;
}): Promise<Data> {
  const queryKey = ["admin", context.identity, context.locale, ...key];
  request.signal.throwIfAborted();
  await context.queryClient.cancelQueries({ queryKey, exact: true });
  request.signal.throwIfAborted();
  const result = await context.queryClient.fetchQuery({
    queryKey,
    queryFn: async ({ signal }) => {
      const lifetime = AbortSignal.any([signal, request.signal]);
      const value = await readWithinAdminLifetime({ signal: lifetime, read });
      lifetime.throwIfAborted();
      return value;
    },
    retry: false,
    staleTime: 0,
  });
  request.signal.throwIfAborted();
  return result;
}
