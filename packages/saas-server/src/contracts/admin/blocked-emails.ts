import { adminOperation } from "@xsaas/saas-server/contracts/admin-operation.ts";
import { z } from "@xsaas/saas-server/contracts/validation.ts";
import { ADMIN_API_TAGS } from "@xsaas/saas-server/contracts/openapi-metadata.ts";
import { adminBlockedEmailIdParamSchema, adminBlockedEmailListSchema, adminBlockedEmailSchema, adminCreateBlockedEmailSchema, adminListBlockedEmailsQuerySchema } from "@xsaas/saas-server/modules/api/schemas/admin.schema.ts";
import { successSchema } from "@xsaas/saas-server/modules/api/schemas/common.schema.ts";
export const adminBlockedEmailContract = {
  adminListBlockedEmails: adminOperation({
    operationId: "adminListBlockedEmails",
    serverAction: false,
    tags: [ADMIN_API_TAGS.blockedEmails],
    summary: "List the registration blocklist",
    description: "Lists the email patterns that may not create an account, newest first. Each entry is one " +
      "of three shapes: an exact address, a whole domain, or a domain and every subdomain under " +
      "it. Entries here never suspend an account that already exists.",
    scope: "admin:read",
    method: "GET",
    path: "/blocked-emails",
    successStatus: 200,
    successDescription: "A page of blocklist entries.",
    input: z.object({ query: adminListBlockedEmailsQuerySchema }),
    output: adminBlockedEmailListSchema,
  }),
  adminCreateBlockedEmail: adminOperation({
    operationId: "adminCreateBlockedEmail",
    serverAction: false,
    tags: [ADMIN_API_TAGS.blockedEmails],
    summary: "Block an email pattern from registering",
    description: "Adds one pattern to the registration blocklist. `pattern` takes exactly three shapes: " +
      "`spam@example.com` blocks that one address, `*@example.com` blocks every address at that " +
      "domain, and `*@*.example.com` blocks that domain AND every subdomain of it. Anything " +
      "else is refused, including a bare domain and a partial wildcard such as " +
      "`ad*@example.com`. Adding an entry blocks new sign-ups, new passkey registrations, new " +
      "Google sign-ups, and team invitations to a matching address. It does NOT suspend the " +
      "accounts that already match — ban those one at a time with adminBanUser. The same " +
      "pattern cannot be added twice.",
    scope: "admin:write",
    method: "POST",
    path: "/blocked-emails",
    successStatus: 200,
    successDescription: "The blocklist entry that was created.",
    input: z.object({ body: adminCreateBlockedEmailSchema }),
    output: adminBlockedEmailSchema,
  }),
  adminDeleteBlockedEmail: adminOperation({
    operationId: "adminDeleteBlockedEmail",
    serverAction: "admin-blocked-emails",
    tags: [ADMIN_API_TAGS.blockedEmails],
    summary: "Remove a blocklist entry",
    description: "Deletes one entry, so addresses it matched can register again. Accounts are unaffected " +
      "either way: the entry never banned anybody.",
    scope: "admin:write",
    method: "DELETE",
    path: "/blocked-emails/{id}",
    successStatus: 200,
    successDescription: "The entry was removed.",
    input: z.object({ params: adminBlockedEmailIdParamSchema }),
    output: successSchema,
  })
};
