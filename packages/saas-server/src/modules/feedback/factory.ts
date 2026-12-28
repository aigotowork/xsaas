/** @aiPurpose Compose feedback policy from explicit per-request collaborators. */
import "server-only";
import type { FeedbackService, FeedbackServiceDependencies } from "./contracts";

import { createFeedbackSubmission } from "./submission";
import { createFeedbackAdministration } from "./admin";
import { createFeedbackContacts } from "./contact";

/** @aiPurpose Create all feedback use cases with injected infrastructure. @aiUsage The application supplies current-request storage/access and native channels; no default instance or identity is captured globally. */
export function createFeedbackService(dependencies: FeedbackServiceDependencies): FeedbackService {
  return {
    ...createFeedbackSubmission(dependencies),
    ...createFeedbackAdministration(dependencies),
    ...createFeedbackContacts(dependencies),
  };
}
