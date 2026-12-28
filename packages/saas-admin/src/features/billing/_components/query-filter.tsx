/** @aiPurpose Keep the native responsive billing form stable while its server markup hydrates. */
"use client";

import { QueryFilter, type QueryFilterProps } from "@ant-design/pro-components";
import { useSyncExternalStore } from "react";

const SERVER_FILTER_SPAN = 8;

/** @aiPurpose Reconcile ProComponents' server and browser initial widths before native resizing takes over. @aiUsage Billing query forms retain native state, collapse and submission behavior. */
export function BillingQueryFilter<T>(props: QueryFilterProps<T>) {
  const span = useSyncExternalStore(subscribeToHydration, clientSpan, serverSpan);
  return <QueryFilter<T> {...props} span={span} />;
}

function subscribeToHydration() {
  return () => undefined;
}

function clientSpan() {
  return undefined;
}

function serverSpan() {
  return SERVER_FILTER_SPAN;
}
