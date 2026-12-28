"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { AdminNavigationLabels } from "./labels";

const AdminShellContext = createContext<AdminShellConfiguration>({ accountLinks: [] });

/** The application supplies installed account destinations and legacy feature label capabilities. */
export function AdminShellProvider({ value, children }: { value: AdminShellConfiguration; children: ReactNode }) {
  return <AdminShellContext value={value}>{children}</AdminShellContext>;
}

export function useAdminShellConfiguration() {
  return useContext(AdminShellContext);
}

export interface AdminAccountLink {
  key: string;
  href: string;
  label: ReactNode;
  icon?: ReactNode;
}

export interface AdminShellConfiguration {
  accountLinks: readonly AdminAccountLink[];
  navigationLabels?: AdminNavigationLabels;
  navigationAliases?: readonly { prefix: string; path: string }[];
}
