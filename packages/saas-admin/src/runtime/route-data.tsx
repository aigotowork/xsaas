"use client";

import { useLoaderData, useRevalidator, useRouteError } from "react-router";
import { useEffect, useRef, type ReactNode } from "react";
import { reportBrowserFault } from "@xsaas/saas-client/runtime/browser-diagnostics.ts";
import { AdminEntryFeedback } from "./entry-feedback";
import { readAdminRoute } from "./route-query";
import { adminErrorStatus } from "./errors";
import type { AdminScreenLoaderInput } from "../composition/contracts";

/**
 * @aiPurpose Render the selected screen after its explicit cookie HTTP reads complete.
 * @aiUsage React Router owns the loader result and replaces it only for the current navigation.
 */
export function AdminRouteContent() {
  return useLoaderData<ReactNode>();
}

/**
 * @aiPurpose Keep authorization, missing records and temporary read failures distinct and retryable.
 * @aiUsage Use as the Admin data router error boundary; mutations keep their existing inline feedback.
 */
export function AdminRouteError() {
  const error = useRouteError();
  const revalidator = useRevalidator();
  const status = adminErrorStatus(error);
  const reported = useRef<unknown>(undefined);
  useEffect(() => {
    if (status >= 500 && reported.current !== error) {
      reported.current = error;
      reportBrowserFault({ error, source: "route" });
    }
  }, [error, status]);
  const retryable = status !== 404 && status !== 401 && status !== 403;
  return <AdminEntryFeedback missing={status === 404}
    retry={retryable ? { pending: revalidator.state !== "idle", run: () => { void revalidator.revalidate(); } } : undefined}
    destination={status === 401 || status === 403 ? "/sign-in" : "/admin"} />;
}

/** @aiPurpose Resolve a screen from one route contribution and preserve query multiplicity. @aiUsage The router invokes this for lazy screens; aborted results never commit. */
export async function loadAdminScreen({ args, context, screen }: AdminScreenLoaderInput) {
  if (screen.capability && !context.capabilities[screen.capability]) {
    throw new Response(null, { status: 404 });
  }
  if (!screen.load) {
    throw new Error(`Admin screen ${screen.path} has no loader.`);
  }
  const screenModule = await screen.load();
  args.request.signal.throwIfAborted();
  const searchParams: Record<string, string | string[]> = {};
  const query = new URL(args.request.url).searchParams;
  for (const key of new Set(query.keys())) {
    const values = query.getAll(key);
    searchParams[key] = values.length === 1 ? values[0] : values;
  }
  const params: Record<string, string> & { locale: typeof context.locale } = { locale: context.locale };
  for (const [name, value] of Object.entries(args.params)) {
    if (value !== undefined) {
      params[name] = value;
    }
  }
  const result = await readAdminRoute({
    context, key: ["screen", screen.path, params, searchParams], request: args.request,
    read: (signal) => screenModule.loadScreen({ locale: context.locale, params, searchParams, signal, actor: context.actor }),
  });
  return result;
}
