"use client";

import { lazy, Suspense, type ComponentType, type ReactNode } from "react";

/**
 * @aiPurpose Keep optional editors and diagnostic tools in their existing lazy chunks without a framework runtime.
 * @aiUsage Declare once at module scope with a named component loader and its local loading view.
 */
export function lazyComponent<Props extends object>({ load, fallback = null }: {
  load: () => Promise<ComponentType<Props>>;
  fallback?: ReactNode;
}) {
  const Component = lazy(async () => ({ default: await load() }));
  return function LazyComponent(props: Props) {
    return <Suspense fallback={fallback}><Component {...props} /></Suspense>;
  };
}
