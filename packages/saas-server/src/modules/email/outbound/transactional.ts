/** @aiPurpose Map existing producers to durable native transactional acceptance. */
import "server-only";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import { EMAIL_TEMPLATE_TYPES } from "../contracts";
import type { BanNoticeEmailInput, PasswordResetEmailInput, TeamInvitationEmailInput, TransactionalEmailSender, UnbanNoticeEmailInput, VerificationEmailInput } from "../contracts";

/** @aiPurpose Bind transactional producers to durable acceptance. @aiUsage Auth callbacks pass native tokens and their original absolute expiry; completion returns void without changing the auth response. */
export function createTransactionalEmails({ submitTransactionalEmail }: Pick<TransactionalEmailSender, "submitTransactionalEmail">): Omit<TransactionalEmailSender, "submitTransactionalEmail"> {
  return { sendPasswordResetEmail, sendVerificationEmail, sendTeamInvitationEmail, sendBanNoticeEmail, sendUnbanNoticeEmail };

  async function sendPasswordResetEmail({ email, resetToken, username, locale = DEFAULT_LOCALE, operation, contentExpiresAt }: PasswordResetEmailInput): Promise<void> {
    await submitTransactionalEmail({
      ...operation, contentExpiresAt,
      payload: { to: email, template: EMAIL_TEMPLATE_TYPES.PASSWORD_RESET, locale, data: { resetToken, username } },
    });
  }

  async function sendVerificationEmail({ email, verificationToken, username, locale = DEFAULT_LOCALE, operation, contentExpiresAt }: VerificationEmailInput): Promise<void> {
    await submitTransactionalEmail({
      ...operation, contentExpiresAt,
      payload: { to: email, template: EMAIL_TEMPLATE_TYPES.EMAIL_VERIFICATION, locale, data: { verificationToken, username } },
    });
  }

  async function sendTeamInvitationEmail({ email, invitationToken, teamName, inviterName, locale = DEFAULT_LOCALE, operation, contentExpiresAt }: TeamInvitationEmailInput): Promise<void> {
    // The caller resolves the inviter's locale: a recipient may not have an account yet.
    await submitTransactionalEmail({
      ...operation, contentExpiresAt,
      payload: { to: email, template: EMAIL_TEMPLATE_TYPES.TEAM_INVITATION, locale, data: { invitationToken, inviterName, teamName } },
    });
  }

  async function sendBanNoticeEmail({ email, username, externalReason, subscriptionCancelled, operation }: BanNoticeEmailInput): Promise<void> {
    await submitTransactionalEmail({
      ...operation, contentExpiresAt: null,
      payload: { to: email, template: EMAIL_TEMPLATE_TYPES.BAN_NOTICE, data: { username, externalReason, subscriptionCancelled } },
    });
  }

  async function sendUnbanNoticeEmail({ email, username, externalReason, cancelledSubscriptionCount, operation }: UnbanNoticeEmailInput): Promise<void> {
    await submitTransactionalEmail({
      ...operation, contentExpiresAt: null,
      payload: { to: email, template: EMAIL_TEMPLATE_TYPES.UNBAN_NOTICE, data: { username, externalReason, cancelledSubscriptionCount } },
    });
  }
}
