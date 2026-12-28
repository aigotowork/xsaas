/** @aiPurpose Verify profile commitment and isolated effects through the native injected policy. */
import { beforeEach, expect, test, vi } from "vitest";
import { createAccountProfile } from "../profile";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import { userSettingsSchema } from "@xsaas/saas-server/modules/identity/schemas/settings.schema.ts";
vi.mock("server-only", () => ({}));
const access = { getCurrentSession: vi.fn(), requireVerifiedEmail: vi.fn() };
const repo = { writeUserProfile: vi.fn(), setUserLocale: vi.fn() };
const effects = { invalidateAuthor: vi.fn(), refreshSessions: vi.fn(), runInBackground: vi.fn() };
const profile = createAccountProfile({ access, repo, effects });
const input = userSettingsSchema.parse({ firstName: "Ada", lastName: "Lovelace" });
const updatedUser = { id: "user-fixture", ...input, email: "ada@example.test" };
const previousUser = { ...updatedUser, firstName: "Previous" };
beforeEach(() => {
  vi.resetAllMocks();
  access.requireVerifiedEmail.mockResolvedValue({ user: { id: updatedUser.id } });
  repo.writeUserProfile.mockResolvedValue({ previousUser, updatedUser });
  effects.invalidateAuthor.mockResolvedValue(undefined);
  effects.refreshSessions.mockResolvedValue(undefined);
});
test("uses authenticated identity and returns the persisted row", async () => {
  expect(await profile.updateUserProfile(input)).toEqual({ success: true, user: updatedUser });
  expect(repo.writeUserProfile).toHaveBeenCalledWith({ userId: updatedUser.id, input });
  expect(effects.invalidateAuthor).toHaveBeenCalledWith({ userId: updatedUser.id, before: previousUser, after: updatedUser });
});
test("does not wait for the author purge", async () => {
  const pending = new Promise<void>(() => {});
  effects.invalidateAuthor.mockReturnValue(pending);
  await expect(profile.updateUserProfile(input)).resolves.toEqual({ success: true, user: updatedUser });
  expect(effects.runInBackground).toHaveBeenCalledTimes(1);
});
test("committed profile survives a session refresh failure", async () => {
  effects.refreshSessions.mockRejectedValue(new Error("KV unavailable"));
  await expect(profile.updateUserProfile(input)).resolves.toEqual({ success: true, user: updatedUser });
});
test("storage failure does not run post-commit effects", async () => {
  repo.writeUserProfile.mockRejectedValue(new Error("D1 unavailable"));
  await expect(profile.updateUserProfile(input)).rejects.toThrow();
  expect(effects.invalidateAuthor).not.toHaveBeenCalled();
  expect(effects.refreshSessions).not.toHaveBeenCalled();
});
test("a deleted account never reports a successful write", async () => {
  repo.writeUserProfile.mockResolvedValue({ previousUser: undefined, updatedUser: undefined });
  await expect(profile.updateUserProfile(input)).rejects.toMatchObject({ code: "INTERNAL_SERVER_ERROR" });
  expect(effects.invalidateAuthor).not.toHaveBeenCalled();
  expect(effects.refreshSessions).not.toHaveBeenCalled();
});
test("anonymous denial precedes storage", async () => {
  access.requireVerifiedEmail.mockRejectedValue(new Error("anonymous"));
  await expect(profile.updateUserProfile(input)).rejects.toThrow("anonymous");
  expect(repo.writeUserProfile).not.toHaveBeenCalled();
});
test("committed profile isolates author invalidation rejection from session refresh", async () => {
  effects.invalidateAuthor.mockRejectedValue(new Error("author cache unavailable"));
  await expect(profile.updateUserProfile(input)).resolves.toEqual({ success: true, user: updatedUser });
  await expect(effects.runInBackground.mock.calls[0][0]).resolves.toBeUndefined();
  expect(effects.refreshSessions).toHaveBeenCalledWith({ userId: updatedUser.id });
});

test("an anonymous locale preference succeeds without storage or profile effects", async () => {
  access.getCurrentSession.mockResolvedValue(null);
  await expect(profile.setUserLocale({ locale: DEFAULT_LOCALE })).resolves.toEqual({ success: true });
  expect(repo.setUserLocale).not.toHaveBeenCalled();
  expect(access.requireVerifiedEmail).not.toHaveBeenCalled();
  expect(effects.refreshSessions).not.toHaveBeenCalled();
});
test("a signed-in locale preference writes only that account and propagates failure", async () => {
  access.getCurrentSession.mockResolvedValue({ user: { id: updatedUser.id } });
  await expect(profile.setUserLocale({ locale: DEFAULT_LOCALE })).resolves.toEqual({ success: true });
  expect(repo.setUserLocale).toHaveBeenCalledExactlyOnceWith({ userId: updatedUser.id, locale: DEFAULT_LOCALE });
  repo.setUserLocale.mockRejectedValue(new Error("D1 unavailable"));
  await expect(profile.setUserLocale({ locale: DEFAULT_LOCALE })).rejects.toThrow("D1 unavailable");
  expect(effects.refreshSessions).not.toHaveBeenCalled();
});
