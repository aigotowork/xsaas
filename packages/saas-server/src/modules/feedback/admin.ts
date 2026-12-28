/** @aiPurpose Read feedback and apply revision-checked handling through explicit access, repo and clock ports. */
import "server-only";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { FEEDBACK_EXCERPT_LENGTH, feedbackHandlingSchema, feedbackIdSchema, listFeedbackSchema } from "@xsaas/saas-server/modules/communications/schemas/feedback.schema.ts";
import type { FeedbackDetail, FeedbackPage, FeedbackSummary, ListFeedbackInput, SetFeedbackHandlingInput, FeedbackRecord } from "./model/index";
import type { FeedbackService, FeedbackServiceDependencies } from "./contracts";

import { selectFeedbackContactTarget, selectFeedbackHandling } from "./rules";
import { feedbackUnavailable, parseFeedbackInput } from "./support";

/** @aiPurpose Implement feedback administration using current-request collaborators. @aiUsage Public operations authorize once; write-only credentials use the private detail loader after mutation. */
export function createFeedbackAdministration({ repo, access, now }: FeedbackServiceDependencies): Pick<FeedbackService, "listFeedback" | "getFeedback" | "setFeedbackHandling"> {
  return { listFeedback, getFeedback, setFeedbackHandling };

  async function listFeedback(input: ListFeedbackInput): Promise<FeedbackPage> {
    await access.requireAdmin("admin:read");
    const parsed = parseFeedbackInput({ schema: listFeedbackSchema, input });
    try {
      const result = await repo.listSubmissions(parsed);
      return { entries: result.entries.map(toFeedbackSummary), totalCount: result.totalCount, page: parsed.page, pageSize: parsed.pageSize };
    } catch {
      throw feedbackUnavailable();
    }
  }

  async function getFeedback({ feedbackId }: { feedbackId: string }): Promise<FeedbackDetail> {
    await access.requireAdmin("admin:read");
    parseFeedbackInput({ schema: feedbackIdSchema, input: { feedbackId } });
    return loadFeedback(feedbackId);
  }

  async function setFeedbackHandling(input: SetFeedbackHandlingInput): Promise<FeedbackDetail> {
    const actorUserId = await access.requireAdmin("admin:write");
    const parsed = parseFeedbackInput({ schema: feedbackHandlingSchema, input });
    const current = await loadFeedback(parsed.feedbackId);
    const decision = selectFeedbackHandling({ current, command: parsed });
    if (decision === "unchanged") {
      return current;
    }
    if (decision === "conflict") {
      throw handlingConflict();
    }
    try {
      const updated = await repo.setHandling({
        feedbackId: parsed.feedbackId, revision: current.revision, previousState: current.state,
        state: parsed.state, actorUserId, now: now(),
      });
      const latest = await loadFeedback(parsed.feedbackId);
      if (!updated && selectFeedbackHandling({ current: latest, command: parsed }) !== "unchanged") {
        throw handlingConflict();
      }
      return latest;
    } catch (error) {
      if (error instanceof ActionError) {
        throw error;
      }
      throw feedbackUnavailable();
    }
  }

  async function loadFeedback(feedbackId: string): Promise<FeedbackDetail> {
    try {
      const entry = await repo.findSubmission({ feedbackId });
      if (!entry) {
        throw new ActionError("NOT_FOUND", { key: "Client.Admin.FeedbackInbox.errorNotFound" });
      }
      const relatedUserExists = await repo.userExists({ userId: entry.userId });
      const email = selectFeedbackContactTarget({ feedback: entry, channel: "email", relatedUserExists });
      const notification = selectFeedbackContactTarget({ feedback: entry, channel: "notification", relatedUserExists });
      return {
        ...toFeedbackSummary(entry), message: entry.message, contactEmail: entry.contactEmail, sourcePath: entry.sourcePath,
        locale: entry.locale, revision: entry.revision, handledAt: entry.handledAt, handledByUserId: entry.handledByUserId,
        contactOptions: {
          email: { available: !("reason" in email), reason: "reason" in email ? "feedback_email_missing" : null },
          notification: { available: !("reason" in notification), reason: "reason" in notification ? "feedback_user_missing" : null },
        },
      };
    } catch (error) {
      if (error instanceof ActionError) {
        throw error;
      }
      throw feedbackUnavailable();
    }
  }
}

function handlingConflict(): ActionError {
  return new ActionError("CONFLICT", { key: "Client.Admin.FeedbackInbox.errorConflict" });
}

function toFeedbackSummary(entry: FeedbackRecord): FeedbackSummary {
  return { id: entry.id, source: entry.source, state: entry.state, userId: entry.userId,
    hasContactEmail: entry.contactEmail !== null, excerpt: entry.message.slice(0, FEEDBACK_EXCERPT_LENGTH), createdAt: entry.createdAt };
}
