/** @aiPurpose Administer normalized registration patterns without banning existing accounts. */
import "server-only";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { parseEmailPattern, type ParsedEmailPattern } from "@xsaas/saas-server/modules/identity/auth/registration-pattern.ts";
import type { BlockedEmailAdministration } from "./contracts";
import type { BlockedEmailRepo } from "@xsaas/saas-server/modules/account/repository/index.ts";
function requireParsedPattern(pattern: string): ParsedEmailPattern {
  const parsed = parseEmailPattern(pattern);

  if (!parsed) {
    throw new ActionError(
      "INPUT_PARSE_ERROR",
      "Not a blocklist pattern: expected an address, `*@example.com`, or `*@*.example.com`.",
    );
  }

  return parsed;
}

/** @aiPurpose Bind trusted blocklist policy. @aiUsage The transport must authorize staff before calling. */
export function createBlockedEmailAdministration({ repo }: { repo: BlockedEmailRepo }): BlockedEmailAdministration {
  return {
    listBlockedEmails: (input) => repo.listBlockedEmails(input),
    async createBlockedEmail({ pattern, reason, createdByUserId }) {
      const parsed = requireParsedPattern(pattern);
      const existing = await repo.findPattern(parsed);
      if (existing) {
        throw new ActionError("CONFLICT", `This pattern is already blocked: ${existing.pattern}`);
      }
      const created = await repo.insert({ ...parsed, reason: reason ?? null, createdByUserId });
      if (!created) {
        throw new ActionError("INTERNAL_SERVER_ERROR", "The blocklist entry could not be created.");
      }
      return created;
    },
    async deleteBlockedEmail({ id }) {
      if (!await repo.delete({ id })) {
        throw new ActionError("NOT_FOUND", "No blocklist entry exists with that id.");
      }
      return { success: true };
    },
    countUsersMatchingPattern({ pattern }) {
      return repo.countMatching(requireParsedPattern(pattern));
    },
  };
}
