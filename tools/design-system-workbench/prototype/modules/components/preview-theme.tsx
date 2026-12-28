/** @aiPurpose Carry canvas tokens into canonical components that render through body portals. */
import { createContext, useContext, type CSSProperties } from "react";
import type { WorkbenchModuleProps } from "../../module-contract";
import { cn } from "@xsaas/ui/lib/utils.ts";

export const ComponentThemeContext = createContext<WorkbenchModuleProps | null>(null);

/** @aiPurpose Read the mounted component canvas state.
 * @aiUsage Call only inside ComponentsModule previews; the shell owns the supplied values. */
export function useComponentTheme() {
  const theme = useContext(ComponentThemeContext);
  if (!theme) {
    throw new Error("Component previews require their canvas theme");
  }
  return theme;
}

/** @aiPurpose Preserve canvas variables when a canonical popup escapes to a body portal.
 * @aiUsage Spread the returned className/style on the real popup or Toaster. */
export function usePopupTheme() {
  const { mode, values } = useComponentTheme();
  // Portals escape the canvas; user-edited variables must travel with the actual popup.
  return { className: cn("cw-popup", mode), style: { ...values, colorScheme: mode } as CSSProperties };
}
