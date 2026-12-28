/** @aiPurpose Declare bounded anonymous or same-origin cookie feedback with a header-owned retry key. */
import { API_BASE_PATH } from "../policy.ts";
import { API_TAGS } from "@xsaas/saas-server/contracts/openapi-metadata.ts";
import { publicOperation } from "@xsaas/saas-server/contracts/public-operation.ts";
import { hiddenFromMcp } from "@xsaas/saas-server/runtime/operation/openapi-extensions.ts";
import { z } from "@xsaas/saas-server/contracts/validation.ts";
import { successSchema } from "@xsaas/saas-server/modules/api/schemas/common.schema.ts";
import { FEEDBACK_JSON_MAX_BYTES, publicFeedbackBodySchema, submitFeedbackSchema } from "@xsaas/saas-server/modules/communications/schemas/feedback.schema.ts";

/** @aiPurpose Publish the existing feedback JSON boundary. @aiUsage Register feedbackRouter in the public root; the web form keeps its distinct submission input and source. */
export const feedbackContract = {
  submitPublicFeedback: publicOperation({
    auth: "none",
    serverAction: false,
    basePath: API_BASE_PATH,
    operationId: "submitPublicFeedback",
    method: "POST",
    path: "/feedback",
    http: { maxBodyBytes: FEEDBACK_JSON_MAX_BYTES, sameOrigin: "when-present", rejectAuthorization: true },
    tags: [API_TAGS.feedback],
    summary: "Submit feedback",
    description: `Stores one immutable feedback submission or confirms an identical retry using the UUID v4 Idempotency-Key header. Send application/json within ${FEEDBACK_JSON_MAX_BYTES} UTF-8 bytes and complete the Turnstile challenge when enabled. Accepts anonymous requests or optional same-origin cookie sessions; Authorization headers are rejected. A supplied origin must match this server, and cookies require that same origin. Locale defaults from the request when omitted. Returns success only after durable acceptance; changing the content or submitter for an existing key returns a conflict.`,
    successStatus: 200,
    successDescription: "The feedback was durably accepted or an identical previous acceptance was recovered.",
    spec: (operation) => ({ ...operation, ...hiddenFromMcp() }),
    input: z.object({
      headers: z.object({ "idempotency-key": submitFeedbackSchema.shape.submissionKey }),
      body: publicFeedbackBodySchema,
    }),
    output: successSchema,
  }),
};
