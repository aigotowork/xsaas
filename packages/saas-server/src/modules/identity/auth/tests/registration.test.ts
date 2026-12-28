/** @aiPurpose Verify registration refusal through an injected uncached blocklist reader. */
import { beforeEach, expect, test, vi } from "vitest";
import { createRegistrationPolicy } from "../blocked-email-guard";

vi.mock("server-only", () => ({}));
const repo = { isEmailBlocked: vi.fn() };
const policy = createRegistrationPolicy({ repo });

beforeEach(() => {
  vi.resetAllMocks();
});

test("rereads the policy for each admission instead of retaining an allowed result", async () => {
  repo.isEmailBlocked.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
  expect(await policy.isEmailBlocked("account@example.test")).toBe(false);
  await expect(policy.assertEmailNotBlocked({ email: "account@example.test" })).rejects.toMatchObject({
    code: "FORBIDDEN", messageKey: "Client.Auth.SignUp.errorEmailNotAllowed",
  });
  expect(repo.isEmailBlocked).toHaveBeenCalledTimes(2);
  expect(repo.isEmailBlocked).toHaveBeenLastCalledWith({ email: "account@example.test" });
});

test("preserves the caller's existing neutral refusal key", async () => {
  repo.isEmailBlocked.mockResolvedValue(true);
  await expect(policy.assertEmailNotBlocked({
    email: "account@example.test", messageKey: "Client.Auth.SignUp.errorEmailNotAllowed",
  })).rejects.toMatchObject({ code: "FORBIDDEN", messageKey: "Client.Auth.SignUp.errorEmailNotAllowed" });
});

test("storage failure cannot silently allow registration", async () => {
  const failure = new Error("D1 unavailable");
  repo.isEmailBlocked.mockRejectedValue(failure);
  await expect(policy.assertEmailNotBlocked({ email: "account@example.test" })).rejects.toBe(failure);
});
