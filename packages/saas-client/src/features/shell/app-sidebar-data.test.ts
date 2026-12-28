import { describe, expect, test } from "vitest";

import { getAppSidebarData } from "@xsaas/saas-client/features/shell/app-sidebar-data.ts";
import { SETTINGS_API_MCP_PATH } from "@xsaas/app/config/constants.ts";
import type { SessionValidationResult } from "@xsaas/saas-server/contracts/types.ts";

describe("getAppSidebarData", () => {
  test("only exposes navigable application destinations", () => {
    const data = getAppSidebarData({ session: createSession({ role: "admin" }) });
    const destinations = data.navMain.flatMap((item) => [item, ...(item.items ?? [])]);

    for (const item of destinations) {
      expect(item.url).toMatch(/^\/(?!\/)/);
    }
  });

  test("includes the admin panel link from a server-provided admin session", () => {
    const data = getAppSidebarData({
      session: createSession({ role: "admin" }),
    });

    expect(data.navMain).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          title: "Admin Panel",
          url: "/admin",
        }),
      ]),
    );
  });

  test("hides the billing nav item when billing is disabled", () => {
    const data = getAppSidebarData({
      session: createSession({ role: "user" }),
      billingEnabled: false,
    });

    expect(data.navMain).not.toEqual(
      expect.arrayContaining([
        expect.objectContaining({ url: "/dashboard/billing" }),
      ]),
    );
  });

  test("includes the billing nav item by default", () => {
    const data = getAppSidebarData({
      session: createSession({ role: "user" }),
    });

    expect(data.navMain).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ url: "/dashboard/billing" }),
      ]),
    );
  });

  test("includes the API & MCP link under settings", () => {
    const data = getAppSidebarData({
      session: createSession({ role: "user" }),
    });

    const settings = data.navMain.find((item) => item.url === "/settings");
    expect(settings?.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ url: SETTINGS_API_MCP_PATH }),
      ]),
    );
  });

  test("does not include the admin panel link for a non-admin session", () => {
    const data = getAppSidebarData({
      session: createSession({ role: "user" }),
    });

    expect(data.navMain).not.toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          title: "Admin Panel",
          url: "/admin",
        }),
      ]),
    );
  });

  test("personal mode hides team navigation for an account with only personal ownership", () => {
    const session = { ...createSession({ role: "user" }), teams: [createWorkspace("personal")] };
    const data = getAppSidebarData({ session, workspaceMode: "personal" });

    expect(data.navMain.some((item) => item.url === "/dashboard/teams")).toBe(false);
    expect(data.teams[0]).toMatchObject({ kind: "personal", slug: "personal" });
    expect(data.navMain.some((item) => item.url === "/dashboard/billing")).toBe(true);
  });

  test("personal mode retains the route to historical shared memberships", () => {
    const session = { ...createSession({ role: "user" }), teams: [createWorkspace("personal"), createWorkspace("shared")] };
    const data = getAppSidebarData({ session, workspaceMode: "personal" });

    expect(data.navMain.some((item) => item.url === "/dashboard/teams")).toBe(true);
    expect(data.teams.map((team) => team.id)).toEqual(["personal", "shared"]);
  });

  test("teams mode keeps shared navigation before any shared workspace is created", () => {
    const data = getAppSidebarData({ session: createSession({ role: "user" }), workspaceMode: "teams" });
    expect(data.navMain.some((item) => item.url === "/dashboard/teams")).toBe(true);
  });
});

function createWorkspace(kind: "personal" | "shared") {
  return {
    id: kind,
    name: kind,
    slug: kind,
    kind,
    role: { id: "owner", name: "owner", isSystemRole: true },
    permissions: [],
    planId: null,
    subscriptionStatus: null,
  };
}

function createSession({ role }: { role: "admin" | "user" }) {
  const now = new Date("2026-05-29T12:00:00.000Z");

  return {
    kind: "cookie" as const,
    id: "session-1",
    userId: "user-1",
    expiresAt: now.getTime() + 60_000,
    createdAt: now.getTime(),
    user: {
      id: "user-1",
      firstName: "Test",
      lastName: "User",
      email: "user@example.com",
      role,
      emailVerified: false,
      emailVerifiedAt: null,
      avatar: null,
      preferredLocale: null,
      bannedAt: null,
      createdAt: now,
      updatedAt: now,
    },
  } satisfies SessionValidationResult;
}
