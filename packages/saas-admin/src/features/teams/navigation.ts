import { ADMIN_TEAMS_PATH, DEFAULT_ADMIN_TABLE_PAGE_SIZE, EMAIL_MAX_LENGTH } from "@xsaas/app/config/constants.ts";
import { getTeamsSchema } from "@xsaas/saas-server/modules/identity/schemas/admin-teams.schema.ts";

export function teamListHref(input: { page: number; pageSize: number; search: string }): string {
  const query = new URLSearchParams({ page: String(input.page), pageSize: String(input.pageSize) });
  if (input.search) {
    query.set("search", input.search.slice(0, EMAIL_MAX_LENGTH));
  }
  return `${ADMIN_TEAMS_PATH}?${query}`;
}

export function teamReturnHref(value: string | string[] | undefined): string {
  if (typeof value !== "string") {
    return ADMIN_TEAMS_PATH;
  }
  const [pathname, query = ""] = value.split("?");
  if (pathname !== ADMIN_TEAMS_PATH || value.includes("#")) {
    return ADMIN_TEAMS_PATH;
  }
  const params = new URLSearchParams(query);
  const result = getTeamsSchema.safeParse({
    page: Number(params.get("page") ?? 1),
    pageSize: Number(params.get("pageSize") ?? DEFAULT_ADMIN_TABLE_PAGE_SIZE),
    search: params.get("search") ?? "",
  });
  return result.success ? teamListHref({ ...result.data, search: result.data.search ?? "" }) : ADMIN_TEAMS_PATH;
}
