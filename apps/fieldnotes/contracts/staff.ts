import { browserOperation } from "@xsaas/saas-server/contracts/browser-operation.ts";
import { z } from "@xsaas/saas-server/contracts/validation.ts";

export const staffContract = {
  listFieldnotesUsers: browserOperation({
    operationId: "listFieldnotesUsers", auth: "admin", browserHttp: true, serverAction: false,
    input: z.object({ page: z.number().int().min(1).max(10_000) }),
    output: z.object({
      users: z.array(z.object({ id: z.string().max(128), email: z.string().max(255).nullable() })).max(25),
      totalPages: z.number().int().min(0),
    }),
  }),
};
