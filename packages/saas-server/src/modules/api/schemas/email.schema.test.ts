/** @aiPurpose Preserve the native email diagnostic vocabulary through the validated HTTP response. */
import { expect, test, vi } from "vitest";
import { EMAIL_LOCAL_CHECK_KEYS, EMAIL_REMOTE_CHECK_KEYS, type EmailDiagnosticView } from "@xsaas/saas-server/modules/email/contracts.ts";
import { createEmailDiagnostics } from "@xsaas/saas-server/modules/email/reading/diagnostics.ts";
import { emailDependencies } from "@xsaas/saas-server/modules/email/tests/dependencies.ts";
import { emailDiagnosticSchema } from "./email.schema";

vi.mock("server-only", () => ({}));

test.each([true, false])("native diagnostics remain assignable after wire validation (simulated: %s)", async (simulated) => {
  const dependencies = emailDependencies({ simulated });
  const failures = { parse: 2, notAccepted: 3, unknown: 4 };
  dependencies.repo.countFailures = vi.fn(async () => failures);
  if (simulated) {
    dependencies.config = { from: undefined, fromName: undefined, replyTo: "invalid-address", accountId: undefined };
    dependencies.bindings = { email: false, content: false, queue: false };
  }

  const native = await createEmailDiagnostics(dependencies).getEmailDiagnostics();
  const response: EmailDiagnosticView = emailDiagnosticSchema.parse(native);
  expect(response).toEqual(native);
  expect(response.localChecks.map(({ key }) => key)).toEqual(EMAIL_LOCAL_CHECK_KEYS);
  expect(response.remoteChecks).toEqual(EMAIL_REMOTE_CHECK_KEYS.map((key) => ({ key, state: "unverified", checkedAt: null })));
  expect(response.failures).toEqual(failures);
  expect(response.mode).toBe(simulated ? "local-simulation" : "remote-capable");
  if (simulated) {
    expect(response.localChecks.find(({ key }) => key === "support-reply-address")?.state).toBe("invalid");
    expect(response.localChecks.find(({ key }) => key === "email-binding")?.state).toBe("missing");
  }
});

test("unknown or misplaced diagnostic keys cannot cross the mail contract", async () => {
  const dependencies = emailDependencies();
  dependencies.repo.countFailures = vi.fn(async () => ({ parse: 0, notAccepted: 0, unknown: 0 }));
  const native = await createEmailDiagnostics(dependencies).getEmailDiagnostics();

  for (const key of ["unknown-check", EMAIL_REMOTE_CHECK_KEYS[0]]) {
    expect(emailDiagnosticSchema.safeParse({ ...native, localChecks: [{ key, state: "present" }] }).success).toBe(false);
  }
  for (const key of ["unknown-check", EMAIL_LOCAL_CHECK_KEYS[0]]) {
    expect(emailDiagnosticSchema.safeParse({ ...native, remoteChecks: [{ key, state: "unverified", checkedAt: null }] }).success).toBe(false);
  }
});
