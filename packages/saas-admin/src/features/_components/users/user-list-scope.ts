/** @aiPurpose Carry the validated user collection scope through detail links and return navigation. */
import { z } from "@xsaas/saas-server/contracts/validation.ts";
import { getUsersSchema } from "@xsaas/saas-server/modules/identity/schemas/admin-users.schema.ts";
import { getValidPageNumber } from "@xsaas/saas-server/runtime/utils/get-valid-page-number.ts";

type UserListScope = z.output<typeof getUsersSchema>;

/** @aiPurpose Serialize only the supported user collection filters. @aiUsage Reuse the result on a user detail URL and the collection return link. */
export function userListQuery(scope: UserListScope): string {
  const query = new URLSearchParams();
  if (scope.emailFilter) {
    query.set("email", scope.emailFilter);
  }
  if (scope.bannedOnly) {
    query.set("banned", "true");
  }
  query.set("page", String(scope.page));
  query.set("pageSize", String(scope.pageSize));
  return query.toString();
}

/** @aiPurpose Resolve the collection return path without accepting an arbitrary destination. @aiUsage Pass route searchParams; invalid values fall back to the default collection. */
export function userListReturnHref(searchParams: Record<string, string | string[] | undefined>): string {
  const parsed = getUsersSchema.safeParse({
    emailFilter: searchParams.email,
    bannedOnly: searchParams.banned === "true",
    page: searchParams.page === undefined ? undefined : getValidPageNumber({ value: searchParams.page }),
    pageSize: searchParams.pageSize === undefined ? undefined : getValidPageNumber({ value: searchParams.pageSize }),
  });
  return parsed.success ? `/admin?${userListQuery(parsed.data)}` : "/admin";
}
