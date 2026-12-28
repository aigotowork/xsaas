/** @aiPurpose Preserve native mail effect inputs, explicit refusal and isolation between configured Storybook scenes. */
import { afterEach, beforeEach, expect, test } from "vitest";
import { adminDeleteMailContentAction, adminRetryMailWorkAction, resetAdminSceneActions } from "./admin-actions.preview";

beforeEach(() => resetAdminSceneActions());
afterEach(() => resetAdminSceneActions());

test.each(["parse", "send"] as const)("unconfigured mail %s and content deletion refuse instead of reporting success", async (kind) => {
  await expect(adminRetryMailWorkAction({ params: { messageId: "unconfigured-message" }, body: { kind } })).rejects.toThrow("Unconfigured admin scene action");
  await expect(adminDeleteMailContentAction({ params: { messageId: "unconfigured-message" } })).rejects.toThrow("Unconfigured admin scene action");
});

test("configured native mail outcomes retain detailed inputs and business refusal", async () => {
  const retryInput = { params: { messageId: "retained-message" }, body: { kind: "send" } } as const;
  const deleteInput = { params: { messageId: "retained-message" } };
  const retryResult = { data: { state: "refused", reason: "send-outcome-unknown" } } satisfies Awaited<ReturnType<typeof adminRetryMailWorkAction>>;
  const deleteResult = { data: { state: "purging" } } satisfies Awaited<ReturnType<typeof adminDeleteMailContentAction>>;
  adminRetryMailWorkAction.mockResolvedValueOnce(retryResult);
  adminDeleteMailContentAction.mockResolvedValueOnce(deleteResult);

  await expect(adminRetryMailWorkAction(retryInput)).resolves.toEqual(retryResult);
  await expect(adminDeleteMailContentAction(deleteInput)).resolves.toEqual(deleteResult);
  expect(adminRetryMailWorkAction).toHaveBeenCalledExactlyOnceWith(retryInput);
  expect(adminDeleteMailContentAction).toHaveBeenCalledExactlyOnceWith(deleteInput);
});

test("reset removes prior calls, configured defaults and queued mail results before the next scene", async () => {
  const retryInput = { params: { messageId: "previous-scene-message" }, body: { kind: "parse" } } as const;
  const deleteInput = { params: { messageId: "previous-scene-message" } };
  adminRetryMailWorkAction.mockResolvedValue({ data: { state: "scheduled", reason: null } });
  adminDeleteMailContentAction.mockResolvedValue({ data: { state: "expired" } });
  await expect(adminRetryMailWorkAction(retryInput)).resolves.toEqual({ data: { state: "scheduled", reason: null } });
  await expect(adminDeleteMailContentAction(deleteInput)).resolves.toEqual({ data: { state: "expired" } });
  adminRetryMailWorkAction.mockResolvedValueOnce({ data: { state: "refused", reason: "queued-scene-result" } });
  adminDeleteMailContentAction.mockResolvedValueOnce({ data: { state: "purging" } });

  resetAdminSceneActions();

  expect(adminRetryMailWorkAction).not.toHaveBeenCalled();
  expect(adminDeleteMailContentAction).not.toHaveBeenCalled();
  for (let invocation = 0; invocation < 2; invocation++) {
    await expect(adminRetryMailWorkAction(retryInput)).rejects.toThrow("Unconfigured admin scene action");
    await expect(adminDeleteMailContentAction(deleteInput)).rejects.toThrow("Unconfigured admin scene action");
  }
});
