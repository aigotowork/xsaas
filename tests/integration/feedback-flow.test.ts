/** @aiPurpose Verify actual feedback D1, session and channel acceptance with controlled infrastructure faults. */
/// <reference types="@cloudflare/vitest-plugin/types" />

import { env } from "cloudflare:workers";
import { and, eq } from "drizzle-orm";
import { Hono } from "hono";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

const requestState = vi.hoisted(() => ({ cookies: new Map<string, string>(), ip: "203.0.113.10" }));

// Only App Router request storage is supplied by the fixture; identity, KV, D1 and both target services are real.
vi.mock("next/headers", () => ({
  cookies: async () => ({
    toString: () => Array.from(requestState.cookies, ([name, value]) => `${name}=${value}`).join("; "),
    get: (name: string) => requestState.cookies.has(name) ? { value: requestState.cookies.get(name) } : undefined,
    set: (name: string, value: string) => { requestState.cookies.set(name, value); },
    delete: (name: string) => { requestState.cookies.delete(name); },
  }),
  headers: async () => new Headers({ host: "example.com", __INTERNAL_TRUSTED_CLIENT_IP: requestState.ip }),
}));

import { ROLES_ENUM } from "@xsaas/saas-server/modules/identity/policy/roles.ts";
import { createAdminApplication } from "@xsaas/saas-server/composition/admin.ts";
import { createContractRoutes } from "@xsaas/saas-server/runtime/http/runtime/contracts/contract-routes.ts";
import { problemJsonErrorHandler } from "@xsaas/saas-server/runtime/http/middleware/problem-json.ts";
import { createApiOperation } from "@xsaas/saas-server/runtime/http/runtime/operation.ts";
import { feedbackRouter } from "@xsaas/saas-server/runtime/http/routes/feedback.ts";
import type { ApiEnv } from "@xsaas/saas-server/runtime/http/types.ts";
import { submitFeedbackAction } from "@xsaas/app/generated/actions/feedback.ts";
import { ADMIN_API_BASE_PATH, API_BASE_PATH, API_KEY_PREFIX_ADMIN } from "@xsaas/app/config/constants.ts";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { apiKeyTable } from "@xsaas/app/db/schema.ts";
import { feedbackContactTable, feedbackSubmissionTable } from "@xsaas/saas-server/modules/feedback/storage/feedback-schema.ts";
import { emailMessageTable } from "@xsaas/saas-server/modules/email/storage/email-schema.ts";
import { notificationTable } from "@xsaas/saas-server/modules/notifications/storage/notification-schema.ts";
import { userTable } from "@xsaas/saas-server/modules/identity/storage/user-schema.ts";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { runWithPrincipal, type ApiPrincipal } from "@xsaas/saas-server/runtime/operation/principal.ts";
import type { EmailService } from "@xsaas/saas-server/modules/email/index.ts";
import { createFeedbackService, type FeedbackService, type FeedbackChallenge } from "@xsaas/saas-server/modules/feedback/index.ts";
import { createFeedbackRepo } from "@xsaas/saas-server/modules/feedback/repository/index.ts";
import { createFeedbackAccess } from "@xsaas/saas-server/composition/communications/feedback-access.ts";
import { createFeedbackChallenge, createFeedbackRateLimiter } from "@xsaas/saas-server/composition/communications/feedback-abuse.ts";
import { createApplicationAdminIdentity } from "@xsaas/saas-server/composition/identity/admin-identity.ts";
import { createApplicationSessionIdentityReader } from "@xsaas/saas-server/composition/identity/session.ts";
import { createApplicationHttpOperationDependencies } from "@xsaas/saas-server/composition/http-operation.ts";
import type { HttpOperationDependencies } from "@xsaas/saas-server/runtime/http/runtime/operation-context.ts";
import { createEmailFixture } from "./helpers/email-service";
import type { SubmitFeedbackCommand } from "@xsaas/saas-server/modules/feedback/index.ts";
import { createApplicationNotificationService } from "@xsaas/saas-server/composition/communications/notifications.ts";
import { createApplicationFeedbackService } from "@xsaas/saas-server/composition/communications/feedback.ts";
import type { NotificationPublisher } from "@xsaas/saas-server/modules/notifications/index.ts";
import { NOTIFICATION_MAX_LIFETIME_MS, NOTIFICATION_MIN_RETENTION_MS, NOTIFICATION_REQUEST_WINDOW_MS } from "@xsaas/saas-server/modules/notifications/policy/index.ts";
import { contactFeedbackSchema, FEEDBACK_JSON_MAX_BYTES, type ContactFeedbackInput } from "@xsaas/saas-server/modules/communications/schemas/feedback.schema.ts";
import { adminFeedbackContactAttemptSchema, adminFeedbackContactSchema, adminFeedbackContactsPageSchema, adminFeedbackDetailSchema, adminFeedbackPageSchema } from "@xsaas/saas-server/modules/api/schemas/feedback.schema.ts";
import * as auth from "@xsaas/saas-server/composition/identity/current-session.ts";
import { runWithFrameworkRequest } from "@xsaas/saas-vinext/utils/request-transport.ts";
import { generateApiKey } from "@xsaas/saas-server/modules/api-keys/format.ts";
import { getApiKeyPrincipal } from "@xsaas/saas-server/composition/identity/api-key-principal.ts";
import * as rateLimit from "@xsaas/saas-cloudflare/runtime/rate-limit.ts";
import { createNativeSession } from "./helpers/session-probe";

const { api: adminApiApp } = createAdminApplication();
const createFeedback = vi.fn<() => Pick<FeedbackService, "submitFeedback">>();
const readCookieSession = vi.fn<HttpOperationDependencies["readCookieSession"]>();
const apiOperation = createApiOperation({
  ...createApplicationHttpOperationDependencies(),
  authenticate: (_c, next) => next(),
  readCookieSession: (request) => readCookieSession(request),
});
const feedbackApi = new Hono<ApiEnv>().basePath(API_BASE_PATH);
feedbackApi.onError(problemJsonErrorHandler);
feedbackApi.route("/", createContractRoutes({ router: feedbackRouter, basePath: API_BASE_PATH, guard: apiOperation, createContext: () => ({ feedback: createFeedback() }) }));

let sequence = 10;
let notificationPublisher: NotificationPublisher;
let feedbackService: FeedbackService;
let feedbackChallenge: FeedbackChallenge;
let email: EmailService;

beforeEach(() => {
  notificationPublisher = createApplicationNotificationService().publisher;
  email = createEmailFixture().service;
  const now = () => new Date();
  feedbackChallenge = createFeedbackChallenge();
  feedbackService = createFeedbackService({
    repo: createFeedbackRepo({ db: getDB() }), access: createFeedbackAccess({ identity: createApplicationAdminIdentity() }),
    challenge: feedbackChallenge, rateLimiter: createFeedbackRateLimiter({ now }),
    emails: email.sender, notifications: notificationPublisher, now,
  });
  createFeedback.mockReset().mockReturnValue(feedbackService);
  readCookieSession.mockReset().mockImplementation((request) => auth.readCookieSessionFromHeaders(request));
  sequence += 1;
  requestState.cookies.clear();
  requestState.ip = `203.0.113.${sequence}`;
});

afterEach(async () => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  await env.D1_DB.prepare("DROP TRIGGER IF EXISTS feedback_reject_insert").run();
  await env.D1_DB.prepare("DROP TRIGGER IF EXISTS feedback_reject_link").run();
});

function submission(changes: Partial<SubmitFeedbackCommand> = {}): SubmitFeedbackCommand {
  return {
    submission: { submissionKey: crypto.randomUUID(), message: "A real feedback submission", contactEmail: null, sourcePath: null, locale: DEFAULT_LOCALE },
    submitter: { userId: null, source: "public_api" }, clientIp: requestState.ip, ...changes,
  };
}

async function principal(role: "admin" | "user" = ROLES_ENUM.ADMIN): Promise<ApiPrincipal> {
  const [record] = await getDB().insert(userTable).values({ email: `${crypto.randomUUID()}@example.com`, role, emailVerified: true, emailVerifiedAt: new Date() }).returning({ id: userTable.id });
  const user = await createApplicationSessionIdentityReader().getUserFromDB(record.id);
  if (!user) {
    throw new Error("Missing fixture user");
  }
  return { kind: "api-key", keyId: crypto.randomUUID(), userId: user.id, user, teams: [], scopes: ["admin:read", "admin:write"], audience: { type: "personal" } };
}

async function persistedPrincipal({ userId, scopes }: { userId: string; scopes: ApiPrincipal["scopes"] }): Promise<ApiPrincipal> {
  const generated = await generateApiKey({ prefix: API_KEY_PREFIX_ADMIN });
  await getDB().insert(apiKeyTable).values({
    userId, name: "Feedback adapter fixture", scopes,
    keyHash: generated.hash, keyPrefix: generated.prefix, last4: generated.last4,
  });
  const resolved = await getApiKeyPrincipal({ secret: generated.secret, identity: createApplicationSessionIdentityReader() });
  if (!resolved) {
    throw new Error("Missing persisted fixture principal");
  }
  return resolved;
}

async function feedbackRecord(command: SubmitFeedbackCommand) {
  const [record] = await getDB().select().from(feedbackSubmissionTable).where(eq(feedbackSubmissionTable.submissionKey, command.submission.submissionKey));
  return record;
}

async function contactFixture(channel: "email" | "notification" = "notification") {
  const admin = await principal();
  const user = await principal(ROLES_ENUM.USER);
  const command = submission({ submitter: { userId: user.userId, source: "web_form" } });
  command.submission.contactEmail = "external-contact@example.com";
  await feedbackService.submitFeedback(command);
  const feedback = await feedbackRecord(command);
  const input: ContactFeedbackInput = { feedbackId: feedback.id, requestKey: crypto.randomUUID(), command: channel === "email"
    ? { channel, content: { subject: "Regarding your feedback", text: "An explicit external message" } }
    : { channel, content: { sourceLocale: DEFAULT_LOCALE, variants: [{ locale: DEFAULT_LOCALE, title: "Regarding your feedback", body: "An explicit private notification" }] } } };
  return { admin, user, feedback, input };
}

describe("feedback submission through real D1", () => {
  test("concurrent same-key submissions and a lost-response retry persist exactly one immutable fact", async () => {
    const command = submission();
    expect(await Promise.all([feedbackService.submitFeedback(command), feedbackService.submitFeedback(command)])).toEqual([{ success: true }, { success: true }]);
    const before = await feedbackRecord(command);
    await feedbackService.submitFeedback({ ...command, submitter: { ...command.submitter, source: "web_form" } });
    const entries = await getDB().select().from(feedbackSubmissionTable).where(eq(feedbackSubmissionTable.submissionKey, command.submission.submissionKey));
    expect(entries).toHaveLength(1);
    expect(entries[0]).toEqual(before);
    expect(before).toMatchObject({ userId: null, contactEmail: null, state: "new", revision: 0 });
  });

  test("changing content or trusted identity conflicts without exposing the original", async () => {
    const command = submission();
    await feedbackService.submitFeedback(command);
    await expect(feedbackService.submitFeedback({ ...command, submission: { ...command.submission, message: "different" } })).rejects.toMatchObject({ code: "CONFLICT" });
    const user = await principal(ROLES_ENUM.USER);
    await expect(feedbackService.submitFeedback({ ...command, submitter: { userId: user.userId, source: "web_form" } })).rejects.toMatchObject({ code: "CONFLICT" });
    expect((await feedbackRecord(command)).userId).toBeNull();
  });

  test("a consumed challenge is never verified again after durable success", async () => {
    vi.spyOn(feedbackChallenge, "isEnabled").mockResolvedValue(true);
    const verify = vi.spyOn(feedbackChallenge, "validate").mockResolvedValueOnce(true).mockResolvedValue(false);
    const command = submission();
    command.submission.captchaToken = "a-once-valid-challenge";
    await feedbackService.submitFeedback(command);
    await feedbackService.submitFeedback(command);
    expect(verify).toHaveBeenCalledTimes(1);
  });

  test("invalid challenges reject, outages fail closed and neither writes a success row", async () => {
    vi.spyOn(feedbackChallenge, "isEnabled").mockResolvedValue(true);
    const verify = vi.spyOn(feedbackChallenge, "validate").mockResolvedValue(false);
    const command = submission();
    command.submission.captchaToken = "invalid";
    await expect(feedbackService.submitFeedback(command)).rejects.toMatchObject({ code: "INPUT_PARSE_ERROR" });
    verify.mockRejectedValueOnce(new Error("challenge outage"));
    await expect(feedbackService.submitFeedback(command)).rejects.toMatchObject({ code: "SERVICE_UNAVAILABLE" });
    expect(await feedbackRecord(command)).toBeUndefined();
  });

  test("KV errors, exhausted budgets and D1 rejection never report acceptance", async () => {
    const command = submission();
    const limiter = vi.spyOn(rateLimit, "checkRateLimit").mockRejectedValueOnce(new Error("KV unavailable"));
    await expect(feedbackService.submitFeedback(command)).rejects.toMatchObject({ code: "SERVICE_UNAVAILABLE" });
    limiter.mockResolvedValueOnce({ success: false, limit: 20, remaining: 0, reset: Date.now() / 1_000 + 60 });
    await expect(feedbackService.submitFeedback(command)).rejects.toMatchObject({ name: "RateLimitError" });
    limiter.mockRestore();
    await env.D1_DB.prepare("CREATE TRIGGER feedback_reject_insert BEFORE INSERT ON feedback_submission BEGIN SELECT RAISE(ABORT, 'fixture write unavailable'); END").run();
    await expect(feedbackService.submitFeedback(command)).rejects.toMatchObject({ code: "SERVICE_UNAVAILABLE" });
    expect(await feedbackRecord(command)).toBeUndefined();
  });

  test("real anonymous JSON and server action reach the same persistent feedback and admin read", async () => {
    const key = crypto.randomUUID();
    const response = await feedbackApi.fetch(new NextRequest("https://example.com/api/feedback", { method: "POST", headers: { "content-type": "application/json", "idempotency-key": key }, body: JSON.stringify({ message: "Anonymous JSON report", locale: DEFAULT_LOCALE }) }));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ success: true });
    const actionCommand = submission();
    expect(await submitFeedbackAction(actionCommand.submission)).toMatchObject({ data: { success: true } });
    const admin = await principal();
    const entries = await runWithPrincipal(admin, () => feedbackService.listFeedback({ page: 1, pageSize: 100 }));
    expect(entries.entries.some((entry) => entry.excerpt === "Anonymous JSON report")).toBe(true);
    const actionRecord = await feedbackRecord(actionCommand);
    const detail = await runWithPrincipal(admin, () => feedbackService.getFeedback({ feedbackId: actionRecord.id }));
    expect(detail).toMatchObject({ message: actionCommand.submission.message, userId: null, source: "web_form" });
  });

  test("real cookie identity is independent of the separately supplied external email", async () => {
    const user = await principal(ROLES_ENUM.USER);
    const { cookie } = await createNativeSession(user.userId);
    const key = crypto.randomUUID();
    const response = await feedbackApi.fetch(new NextRequest("https://example.com/api/feedback", { method: "POST", headers: {
      "content-type": "application/json", "idempotency-key": key, origin: "https://example.com", cookie,
    }, body: JSON.stringify({ message: "Signed-in feedback", contactEmail: "Other@Example.com", locale: DEFAULT_LOCALE }) }));
    expect(response.status).toBe(200);
    const [record] = await getDB().select().from(feedbackSubmissionTable).where(eq(feedbackSubmissionTable.submissionKey, key));
    expect(record).toMatchObject({ userId: user.userId, contactEmail: "other@example.com" });
  });

  test.each([
    { headers: { authorization: "Bearer unused" }, body: { message: "x" }, status: 400 },
    { headers: { origin: "https://other.example" }, body: { message: "x" }, status: 403 },
    { headers: { cookie: "unrelated=1" }, body: { message: "x" }, status: 403 },
    { headers: { "content-type": "text/plain" }, body: { message: "x" }, status: 415 },
    { headers: {}, body: { message: "x", userId: "forged" }, status: 400 },
    { headers: {}, body: { message: "x", source: "web_form" }, status: 400 },
  ])("JSON protects input and origin before any persistence: $status", async ({ headers, body, status }) => {
    const key = crypto.randomUUID();
    const requestHeaders = new Headers({ "content-type": "application/json", "idempotency-key": key });
    for (const [name, value] of Object.entries(headers)) {
      if (value !== undefined) {
        requestHeaders.set(name, value);
      }
    }
    const response = await feedbackApi.fetch(new NextRequest("https://example.com/api/feedback", { method: "POST", headers: requestHeaders, body: JSON.stringify(body) }));
    expect(response.status).toBe(status);
    const [record] = await getDB().select().from(feedbackSubmissionTable).where(eq(feedbackSubmissionTable.submissionKey, key));
    expect(record).toBeUndefined();
  });

  test("JSON counts bytes before parsing even when Content-Length is absent", async () => {
    const stream = new ReadableStream<Uint8Array>({ start(controller) { controller.enqueue(new Uint8Array(FEEDBACK_JSON_MAX_BYTES + 1)); controller.close(); } });
    const response = await feedbackApi.fetch(new NextRequest("https://example.com/api/feedback", { method: "POST", headers: { "content-type": "application/json" }, body: stream }));
    expect(response.status).toBe(413);
  });

  test("a session backend outage stays unavailable instead of anonymously saving", async () => {
    vi.spyOn(auth, "readCookieSessionFromHeaders").mockRejectedValueOnce(new Error("identity unavailable"));
    const response = await feedbackApi.fetch(new NextRequest("https://example.com/api/feedback", { method: "POST", headers: { "content-type": "application/json", "idempotency-key": crypto.randomUUID(), origin: "https://example.com", cookie: "session=unavailable" }, body: JSON.stringify({ message: "must not become anonymous" }) }));
    expect(response.status).toBe(503);
  });
});

describe("live administrator authorization and revision handling", () => {
  test("anonymous, non-admin, demoted, banned, team-scoped and missing-scope callers cannot read", async () => {
    await expect(runWithFrameworkRequest({ method: "GET", run: () => feedbackService.listFeedback({ page: 1, pageSize: 10 }) })).rejects.toMatchObject({ code: "NOT_AUTHORIZED" });
    const user = await principal(ROLES_ENUM.USER);
    await expect(runWithPrincipal(user, () => feedbackService.listFeedback({ page: 1, pageSize: 10 }))).rejects.toMatchObject({ code: "FORBIDDEN" });
    const admin = await principal();
    await expect(runWithPrincipal({ ...admin, audience: { type: "team", teamId: "untrusted-team" } }, () => feedbackService.listFeedback({ page: 1, pageSize: 10 }))).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(runWithPrincipal({ ...admin, scopes: [] }, () => feedbackService.listFeedback({ page: 1, pageSize: 10 }))).rejects.toMatchObject({ code: "FORBIDDEN" });
    await getDB().update(userTable).set({ role: ROLES_ENUM.USER }).where(eq(userTable.id, admin.userId));
    await expect(runWithPrincipal(admin, () => feedbackService.listFeedback({ page: 1, pageSize: 10 }))).rejects.toMatchObject({ code: "FORBIDDEN" });
    await getDB().update(userTable).set({ role: ROLES_ENUM.ADMIN, bannedAt: new Date() }).where(eq(userTable.id, admin.userId));
    await expect(runWithPrincipal(admin, () => feedbackService.listFeedback({ page: 1, pageSize: 10 }))).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  test("same-target concurrent handling preserves one actor/time; stale opposite state conflicts; write-only credentials work", async () => {
    const command = submission();
    await feedbackService.submitFeedback(command);
    const feedback = await feedbackRecord(command);
    const first = await principal();
    const second = await principal();
    const results = await Promise.all([
      runWithPrincipal({ ...first, scopes: ["admin:write"] }, () => feedbackService.setFeedbackHandling({ feedbackId: feedback.id, expectedRevision: 0, state: "handled" })),
      runWithPrincipal(second, () => feedbackService.setFeedbackHandling({ feedbackId: feedback.id, expectedRevision: 0, state: "handled" })),
    ]);
    const persisted = await feedbackRecord(command);
    expect(persisted.revision).toBe(1);
    expect(results[0].handledByUserId).toBe(persisted.handledByUserId);
    expect(results[1].handledAt).toEqual(persisted.handledAt);
    await expect(runWithPrincipal(first, () => feedbackService.setFeedbackHandling({ feedbackId: feedback.id, expectedRevision: 0, state: "new" }))).rejects.toMatchObject({ code: "CONFLICT" });
    const reopened = await runWithPrincipal(first, () => feedbackService.setFeedbackHandling({ feedbackId: feedback.id, expectedRevision: 1, state: "new" }));
    expect(reopened).toMatchObject({ revision: 2, state: "new", handledAt: null, handledByUserId: null });
  });

  test("account deletion clears the original association and never rebinds by email", async () => {
    const user = await principal(ROLES_ENUM.USER);
    const command = submission({ submitter: { userId: user.userId, source: "web_form" } });
    command.submission.contactEmail = user.user.email;
    await feedbackService.submitFeedback(command);
    await getDB().delete(userTable).where(eq(userTable.id, user.userId));
    expect((await feedbackRecord(command)).userId).toBeNull();
    await expect(feedbackService.submitFeedback(command)).rejects.toMatchObject({ code: "CONFLICT" });
  });
});

describe("durable feedback contact through the real notification/email domains", () => {
  test.each(["notification", "email"] as const)("mounted admin adapters handle feedback and %s contacts through the trusted principal middleware", async (channel) => {
    const { admin: fixtureAdmin, feedback, input } = await contactFixture(channel);
    const admin = await persistedPrincipal({ userId: fixtureAdmin.userId, scopes: fixtureAdmin.scopes });
    const writer = await persistedPrincipal({ userId: admin.userId, scopes: ["admin:write"] });
    const base = `https://example.com${ADMIN_API_BASE_PATH}/feedback`;
    const post = () => runWithPrincipal(writer, () => adminApiApp.request(`${base}/${feedback.id}/contacts`, {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ requestKey: input.requestKey, command: input.command }),
    }));
    const created = await post();
    expect(created.status).toBe(200);
    const acceptance = adminFeedbackContactAttemptSchema.parse(await created.json());
    expect(acceptance).toMatchObject({ actorUserId: admin.userId, channel, replayed: false, acceptance: { state: "accepted" } });
    const replay = await post();
    expect(replay.status).toBe(200);
    expect(adminFeedbackContactAttemptSchema.parse(await replay.json())).toMatchObject({ contactId: acceptance.contactId, replayed: true });
    const lookup = await runWithPrincipal(admin, () => adminApiApp.request(`${base}/${feedback.id}/contacts/${input.requestKey}`));
    expect(lookup.status).toBe(200);
    expect(adminFeedbackContactSchema.parse(await lookup.json())).toMatchObject({ contactId: acceptance.contactId, acceptance: acceptance.acceptance, target: { channel } });
    const contacts = await runWithPrincipal(admin, () => adminApiApp.request(`${base}/${feedback.id}/contacts?page=1&pageSize=1`));
    expect(contacts.status).toBe(200);
    expect(adminFeedbackContactsPageSchema.parse(await contacts.json())).toMatchObject({ page: 1, pageSize: 1, totalCount: 1 });
    const detail = await runWithPrincipal(admin, () => adminApiApp.request(`${base}/${feedback.id}`));
    expect(detail.status).toBe(200);
    expect(adminFeedbackDetailSchema.parse(await detail.json())).toMatchObject({ id: feedback.id, state: "new", revision: 0 });
    const changed = await runWithPrincipal(writer, () => adminApiApp.request(`${base}/${feedback.id}/handling`, {
      method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ state: "handled", expectedRevision: 0 }),
    }));
    expect(changed.status).toBe(200);
    expect(adminFeedbackDetailSchema.parse(await changed.json())).toMatchObject({ state: "handled", handledByUserId: admin.userId, revision: 1 });
    const listing = await runWithPrincipal(admin, () => adminApiApp.request(`${base}?state=handled&page=1&pageSize=1`));
    expect(listing.status).toBe(200);
    expect(adminFeedbackPageSchema.parse(await listing.json()).entries.every((entry) => entry.state === "handled")).toBe(true);
  });

  test("notification contact reaches only the original user, supports personal reading and leaves handling alone", async () => {
    const { admin, user, feedback, input } = await contactFixture();
    const result = await runWithPrincipal(admin, () => createApplicationFeedbackService().contactFeedbackSubmitter(input));
    expect(result).toMatchObject({ replayed: false, acceptance: { state: "accepted" } });
    const inbox = await runWithPrincipal(user, () => createApplicationNotificationService().inbox.list({ locale: DEFAULT_LOCALE }));
    expect(inbox.items.some((entry) => entry.notificationId === (result.acceptance.state === "accepted" ? result.acceptance.targetId : null))).toBe(true);
    if (result.acceptance.state !== "accepted") {
      throw new Error("Expected committed notification");
    }
    const targetId = result.acceptance.targetId;
    await runWithPrincipal(user, () => createApplicationNotificationService().inbox.markRead({ notificationId: targetId }));
    const after = await runWithPrincipal(admin, () => feedbackService.getFeedback({ feedbackId: feedback.id }));
    expect(after).toMatchObject({ state: "new", revision: 0, message: feedback.message });
    const [contact] = await getDB().select().from(feedbackContactTable).where(eq(feedbackContactTable.requestKey, input.requestKey));
    expect(contact).toMatchObject({ recipientUserId: user.userId, recipientEmail: null, actorUserId: admin.userId });
  });

  test("accepted replay ignores new content and never republishes even after target cleanup", async () => {
    const { admin, input } = await contactFixture();
    const contacts = feedbackService;
    const accepted = await runWithPrincipal(admin, () => contacts.contactFeedbackSubmitter(input));
    if (accepted.acceptance.state !== "accepted") {
      throw new Error("Expected accepted contact");
    }
    await getDB().delete(notificationTable).where(eq(notificationTable.id, accepted.acceptance.targetId));
    const publish = vi.spyOn(notificationPublisher, "publishUserNotification");
    const replay = await runWithPrincipal(admin, () => contacts.contactFeedbackSubmitter({ ...input, command: { channel: "notification", content: { sourceLocale: DEFAULT_LOCALE, variants: [{ locale: DEFAULT_LOCALE, title: "Changed", body: "Must never publish this" }] } } }));
    expect(replay).toMatchObject({ replayed: true, acceptance: accepted.acceptance });
    expect(publish).not.toHaveBeenCalled();
  });

  test("a target commit followed by a lost response is repaired from primary without another publication", async () => {
    const { admin, input } = await contactFixture();
    const contacts = feedbackService;
    const original = notificationPublisher.publishUserNotification;
    vi.spyOn(notificationPublisher, "publishUserNotification").mockImplementationOnce(async (command) => { await original(command); throw new Error("response lost"); });
    const result = await runWithPrincipal(admin, () => contacts.contactFeedbackSubmitter(input));
    expect(result.acceptance.state).toBe("accepted");
    const records = await getDB().select().from(notificationTable).where(and(eq(notificationTable.sourceNamespace, "feedback-contact"), eq(notificationTable.requestKey, result.contactId)));
    expect(records).toHaveLength(1);
  });

  test("a failed contact association recovers the original publication on a later read", async () => {
    const { admin, input } = await contactFixture();
    const contacts = feedbackService;
    await env.D1_DB.prepare("CREATE TRIGGER feedback_reject_link BEFORE UPDATE OF targetId ON feedback_contact BEGIN SELECT RAISE(ABORT, 'fixture link unavailable'); END").run();
    await runWithPrincipal(admin, () => contacts.contactFeedbackSubmitter(input)).catch(() => undefined);
    await env.D1_DB.prepare("DROP TRIGGER feedback_reject_link").run();
    const result = await runWithPrincipal(admin, () => contacts.getFeedbackContact({ feedbackId: input.feedbackId, requestKey: input.requestKey }));
    expect(result.acceptance.state).toBe("accepted");
    const publish = vi.spyOn(notificationPublisher, "publishUserNotification");
    expect((await runWithPrincipal(admin, () => contacts.contactFeedbackSubmitter(input))).replayed).toBe(true);
    expect(publish).not.toHaveBeenCalled();
  });

  test("an unavailable primary lookup does not publish or downgrade saved acceptance", async () => {
    const { admin, input } = await contactFixture();
    const contacts = feedbackService;
    vi.spyOn(notificationPublisher, "getNotificationByRequest").mockRejectedValue(new Error("primary unavailable"));
    const publish = vi.spyOn(notificationPublisher, "publishUserNotification");
    const result = await runWithPrincipal(admin, () => contacts.contactFeedbackSubmitter(input));
    expect(result).toMatchObject({ replayed: false, acceptance: { state: "unconfirmed" } });
    expect(publish).not.toHaveBeenCalled();
  });

  test("an unconfirmed lost association cannot republish a cleaned notification after its original first-admission window", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const { admin, input } = await contactFixture();
    await env.D1_DB.prepare("CREATE TRIGGER feedback_reject_link BEFORE UPDATE OF targetId ON feedback_contact BEGIN SELECT RAISE(ABORT, 'fixture link unavailable'); END").run();
    await runWithPrincipal(admin, () => createApplicationFeedbackService().contactFeedbackSubmitter(input)).catch(() => undefined);
    const [contact] = await getDB().select().from(feedbackContactTable).where(eq(feedbackContactTable.requestKey, input.requestKey));
    expect(contact).toMatchObject({ acceptanceState: "unconfirmed", targetId: null });
    const original = await notificationPublisher.getNotificationByRequest({ requestKey: contact.id });
    expect(original?.status).toBe("completed");
    await env.D1_DB.prepare("DROP TRIGGER feedback_reject_link").run();

    const elapsed = Math.max(NOTIFICATION_MAX_LIFETIME_MS, NOTIFICATION_MIN_RETENTION_MS, NOTIFICATION_REQUEST_WINDOW_MS) + 1_000;
    vi.setSystemTime(new Date(contact.createdAt.getTime() + elapsed));
    await createApplicationNotificationService().maintenance.cleanupExpired();
    expect(await notificationPublisher.getNotificationByRequest({ requestKey: contact.id })).toBeNull();
    const retry = await runWithPrincipal(admin, () => createApplicationFeedbackService().contactFeedbackSubmitter(input));
    expect(retry).toMatchObject({ contactId: contact.id, createdAt: contact.createdAt, replayed: false,
      acceptance: { state: "unconfirmed", code: "notification_request_expired" } });
    expect(await notificationPublisher.getNotificationByRequest({ requestKey: contact.id })).toBeNull();
    const [saved] = await getDB().select().from(feedbackContactTable).where(eq(feedbackContactTable.id, contact.id));
    expect(saved).toMatchObject({ requestKey: input.requestKey, targetId: null, createdAt: contact.createdAt, acceptanceState: "unconfirmed" });
    expect(await getDB().select().from(feedbackContactTable).where(eq(feedbackContactTable.feedbackId, input.feedbackId))).toHaveLength(1);
  });

  test("a native retired email repairs the original message association and never resubmits content", async () => {
    const { admin, feedback, input } = await contactFixture("email");
    await env.D1_DB.prepare("CREATE TRIGGER feedback_reject_link BEFORE UPDATE OF targetId ON feedback_contact BEGIN SELECT RAISE(ABORT, 'fixture link unavailable'); END").run();
    await runWithPrincipal(admin, () => feedbackService.contactFeedbackSubmitter(input)).catch(() => undefined);
    const [contact] = await getDB().select().from(feedbackContactTable).where(eq(feedbackContactTable.requestKey, input.requestKey));
    expect(contact).toMatchObject({ acceptanceState: "unconfirmed", targetId: null });
    const lookup = await email.sender.findEmailRequest({ source: { kind: "feedback", id: feedback.id }, requestKey: contact.id });
    if (lookup.state !== "found") {
      throw new Error("Expected durable original email acceptance");
    }
    const messageId = lookup.receipt.messageId;
    expect(await email.admin.deleteEmailContent({ messageId })).toEqual({ state: "expired" });
    expect(await email.sender.findEmailRequest({ source: { kind: "feedback", id: feedback.id }, requestKey: contact.id })).toMatchObject({ state: "retired", messageId });
    await env.D1_DB.prepare("DROP TRIGGER feedback_reject_link").run();
    const send = vi.spyOn(email.sender, "sendEmail");
    const recovered = await runWithPrincipal(admin, () => feedbackService.getFeedbackContact({ feedbackId: feedback.id, requestKey: input.requestKey }));
    expect(recovered).toMatchObject({ acceptance: { state: "accepted", targetId: messageId }, target: { channel: "email", result: { state: "retired", messageId } } });
    const replay = await runWithPrincipal(admin, () => feedbackService.contactFeedbackSubmitter({ ...input, command: { channel: "email", content: { subject: "Different content", text: "Must not rebuild retired content" } } }));
    expect(replay).toMatchObject({ replayed: true, acceptance: recovered.acceptance });
    expect(send).not.toHaveBeenCalled();
    expect(await getDB().select().from(emailMessageTable).where(eq(emailMessageTable.id, messageId))).toHaveLength(1);
    expect(await getDB().select().from(feedbackContactTable).where(eq(feedbackContactTable.feedbackId, feedback.id))).toHaveLength(1);
  });

  test("external request keys cannot change feedback, channel or trusted administrator", async () => {
    const { admin, input } = await contactFixture();
    await runWithPrincipal(admin, () => createApplicationFeedbackService().contactFeedbackSubmitter(input));
    const other = await principal();
    await expect(runWithPrincipal(other, () => createApplicationFeedbackService().contactFeedbackSubmitter(input))).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(runWithPrincipal(admin, () => createApplicationFeedbackService().contactFeedbackSubmitter({ ...input, command: { channel: "email", content: { subject: "different channel", text: "must conflict" } } }))).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(runWithPrincipal(admin, () => createApplicationFeedbackService().contactFeedbackSubmitter({ ...input, feedbackId: "another-feedback" }))).rejects.toMatchObject({ code: "CONFLICT" });
  });

  test("missing original targets still permit feedback handling; forged targets are rejected", async () => {
    const command = submission();
    await feedbackService.submitFeedback(command);
    const feedback = await feedbackRecord(command);
    const admin = await principal();
    const input: ContactFeedbackInput = { feedbackId: feedback.id, requestKey: crypto.randomUUID(), command: { channel: "email", content: { subject: "No target", text: "No target" } } };
    await expect(runWithPrincipal(admin, () => createApplicationFeedbackService().contactFeedbackSubmitter(input))).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    expect(contactFeedbackSchema.safeParse({ ...input, recipientEmail: "forged@example.com" }).success).toBe(false);
    expect((await runWithPrincipal(admin, () => feedbackService.setFeedbackHandling({ feedbackId: feedback.id, expectedRevision: 0, state: "handled" }))).state).toBe("handled");
  });

  test("real email acceptance writes only the fixed external target, then original receipt replays", async () => {
    const { admin, feedback, input } = await contactFixture("email");
    const result = await runWithPrincipal(admin, () => createApplicationFeedbackService().contactFeedbackSubmitter(input));
    expect(result.acceptance.state).toBe("accepted");
    const lookup = await email.sender.findEmailRequest({ source: { kind: "feedback", id: feedback.id }, requestKey: result.contactId });
    expect(lookup.state).toBe("found");
    const replay = await runWithPrincipal(admin, () => createApplicationFeedbackService().contactFeedbackSubmitter(input));
    expect(replay).toMatchObject({ replayed: true, acceptance: result.acceptance });
    const page = await runWithPrincipal(admin, () => createApplicationFeedbackService().listFeedbackContacts({ feedbackId: feedback.id, page: 1, pageSize: 10 }));
    expect(page.totalCount).toBe(1);
  });

  test("an explicit native email configuration refusal stays rejected without losing the feedback", async () => {
    const { admin, feedback, input } = await contactFixture("email");
    vi.spyOn(email.sender, "sendEmail").mockRejectedValueOnce(new ActionError("EMAIL_SUPPORT_NOT_READY", "Missing support configuration."));
    const result = await runWithPrincipal(admin, () => feedbackService.contactFeedbackSubmitter(input));
    expect(result).toMatchObject({ acceptance: { state: "rejected", code: "EMAIL_SUPPORT_NOT_READY" } });
    expect((await runWithPrincipal(admin, () => feedbackService.getFeedback({ feedbackId: feedback.id }))).message).toBe(feedback.message);
  });
});
