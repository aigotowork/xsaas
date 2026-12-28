/** @aiPurpose Build the existing complete invitation lists for migrated-D1 result and work verification. */
import "server-only";

import type { getDB } from "@xsaas/saas-cloudflare/database/index.ts";

export function createPendingTeamInvitationsQuery({ database, teamId, now }: {
  database: ReturnType<typeof getDB>;
  teamId: string;
  now: Date;
}) {
  return database.query.teamInvitationTable.findMany({
    where: {
      teamId,
      acceptedAt: { isNull: true },
      expiresAt: { gt: now },
    },
    columns: {
      id: true,
      email: true,
      roleId: true,
      isSystemRole: true,
      createdAt: true,
      expiresAt: true,
    },
  });
}

export function createPendingUserInvitationsQuery({ database, email, now }: {
  database: ReturnType<typeof getDB>;
  email: string;
  now: Date;
}) {
  return database.query.teamInvitationTable.findMany({
    where: {
      email,
      acceptedAt: { isNull: true },
      expiresAt: { gt: now },
    },
    with: {
      team: {
        columns: {
          id: true,
          name: true,
          slug: true,
          avatarUrl: true,
        },
      },
      invitedByUser: {
        columns: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
          avatar: true,
        },
      },
    },
  });
}
