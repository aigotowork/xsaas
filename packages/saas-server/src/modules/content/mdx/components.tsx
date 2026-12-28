/** @aiPurpose Keep the small built-in MDX component set independent from CMS and database reads. */
import "server-only";
import type { ReactNode } from "react";

/** @aiPurpose Render a static note. @aiUsage Use Callout with Markdown children; its text adapter preserves all children. */
function Callout({ children }: { children?: ReactNode }) {
  return <aside className="my-4 rounded-lg border p-4">{children}</aside>;
}

export const FILE_CONTENT_COMPONENTS = { Callout };
