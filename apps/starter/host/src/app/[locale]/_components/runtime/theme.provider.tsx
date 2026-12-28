/** @aiPurpose Adapt the theme context and its hydration script for the root runtime. */
"use client";

import type { ComponentProps } from "react";
import { ThemeProvider as NextThemesProvider } from "next-themes";

// React 19 must not execute another theme script when this client boundary remounts.
const THEME_SCRIPT_PROPS = {
  type: typeof window === "undefined" ? "text/javascript" : "text/plain",
};

/** @aiPurpose Supply the application theme context. @aiUsage Compose session synchronization and navigation feedback separately in RootShell. */
export function ThemeProvider({ children, ...props }: ComponentProps<typeof NextThemesProvider>) {
  return (
    <NextThemesProvider {...props} attribute="class" scriptProps={THEME_SCRIPT_PROPS}>
      {children}
    </NextThemesProvider>
  );
}
