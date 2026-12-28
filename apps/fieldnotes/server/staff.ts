import "server-only";

import { implement } from "@orpc/server";
import { operationMiddleware, type OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";
import { staffContract } from "../contracts/staff.ts";
import type { createStaffContext } from "./workspace-context.ts";

const staff = implement(staffContract).$context<ReturnType<typeof createStaffContext> & { operation: OperationContext }>().use(operationMiddleware);

export const staffRouter = staff.router({
  listFieldnotesUsers: staff.listFieldnotesUsers.handler(({ input, context }) => context.listUsers(input)),
});
