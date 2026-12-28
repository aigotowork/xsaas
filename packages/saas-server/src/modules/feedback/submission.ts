/** @aiPurpose Accept one immutable feedback submission using a stable key, shared limits and challenge checks. */
import "server-only";

import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { submitFeedbackSchema } from "@xsaas/saas-server/modules/communications/schemas/feedback.schema.ts";
import { RateLimitError } from "@xsaas/saas-cloudflare/runtime/with-rate-limit.ts";

import type { SubmitFeedbackCommand, FeedbackRecord } from "./model/index";
import type { FeedbackService, FeedbackServiceDependencies } from "./contracts";

import { isSameFeedbackSubmission } from "./rules";
import { feedbackUnavailable } from "./support";

/** @aiPurpose Persist one immutable submission or recover the same result. @aiUsage Adapters supply trusted identity and sanitized IP; never derive an account from contactEmail. */
export function createFeedbackSubmission({ repo, challenge, rateLimiter, now }: FeedbackServiceDependencies): Pick<FeedbackService, "submitFeedback"> {
  return { submitFeedback };

  async function submitFeedback(command: SubmitFeedbackCommand): Promise<{ success: true }> {
    const parsed = submitFeedbackSchema.safeParse(command.submission);
    if (!parsed.success) {
      throw new ActionError("INPUT_PARSE_ERROR", { key: "Client.Errors.invalidInput" });
    }
    const normalized = { ...command, submission: parsed.data };

    try {
      await rateLimiter.charge({ key: command.clientIp ?? "unknown-ip", bucket: "submit-ip" });
      if (command.submitter.userId) {
        await rateLimiter.charge({ key: command.submitter.userId, bucket: "submit-user" });
      }

      const existing = await repo.findSubmissionByKey({ submissionKey: parsed.data.submissionKey });
      if (existing) {
        return replayFeedback({ existing, command: normalized });
      }

      const challengeReplay = await verifyChallengeOrRecoverSubmission(normalized);
      if (challengeReplay) {
        return challengeReplay;
      }

      const { captchaToken: __captchaToken, ...submission } = parsed.data;
      const inserted = await repo.insertSubmission({ submission, submitter: command.submitter, now: now() });

      if (!inserted) {
        const winner = await repo.findSubmissionByKey({ submissionKey: submission.submissionKey });
        if (!winner) {
          throw feedbackUnavailable();
        }
        return replayFeedback({ existing: winner, command: normalized });
      }
      return { success: true };
    } catch (error) {
      if (error instanceof ActionError || error instanceof RateLimitError) {
        throw error;
      }
      throw feedbackUnavailable();
    }
  }

  async function verifyChallengeOrRecoverSubmission(command: SubmitFeedbackCommand): Promise<{ success: true } | null> {
    if (!await challenge.isEnabled()) {
      return null;
    }
    const token = command.submission.captchaToken;
    const valid = token ? await challenge.validate(token) : false;
    if (valid) {
      return null;
    }
    // Another same-key request may have consumed the challenge and committed while we verified it.
    const committed = await repo.findSubmissionByKey({ submissionKey: command.submission.submissionKey });
    if (committed) {
      return replayFeedback({ existing: committed, command });
    }
    throw new ActionError("INPUT_PARSE_ERROR", { key: "Client.Auth.Common.errorCaptcha" });
  }
}

function replayFeedback({ existing, command }: {
  existing: FeedbackRecord;
  command: SubmitFeedbackCommand;
}): { success: true } {
  if (!isSameFeedbackSubmission({ existing, command })) {
    throw new ActionError("CONFLICT", { key: "Client.Feedback.errorConflict" });
  }
  return { success: true };
}

