import { beforeEach, expect, test, vi } from "vitest";
import { ADMIN_TEAMS_PATH, ADMIN_USERS_PATH } from "@xsaas/app/config/constants.ts";

const path = vi.hoisted(() => vi.fn());
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: path }));
const { revalidateAdminApiKey } = await import("./admin-revalidate");

beforeEach(() => vi.resetAllMocks());

test("refreshes source owner, workspace and customer workbench after a revoke", () => {
  revalidateAdminApiKey({ userId: "owner", teamId: "workspace" });
  expect(path.mock.calls.map(([value]) => value)).toEqual([
    `${ADMIN_TEAMS_PATH}/workspace`, ADMIN_TEAMS_PATH, `${ADMIN_USERS_PATH}/owner`, "/admin/api-keys",
  ]);
});

test("each post-commit refresh failure stays independent of the mutation result", () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
  path.mockImplementation(() => { throw new Error("invalidation unavailable"); });
  expect(() => revalidateAdminApiKey({ userId: "owner", teamId: "workspace" })).not.toThrow();
  expect(path).toHaveBeenCalledWith("/admin/api-keys");
  expect(log).toHaveBeenCalledTimes(2);
  log.mockRestore();
});
