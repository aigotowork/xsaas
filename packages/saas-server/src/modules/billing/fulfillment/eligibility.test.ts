/** @aiPurpose Pin recoverable recipient refusal classification independently of authentication or actors. */
import { expect, test, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { selectPromotionRecipientFailure } from "./eligibility";

test("a live eligible personal owner is ready", () => {
  expect(selectPromotionRecipientFailure({ ready: 1, bannedAt: null })).toBeNull();
});

test("missing or unverified personal owners remain recoverable", () => {
  expect(selectPromotionRecipientFailure(null)).toBe("recipient_not_ready");
  expect(selectPromotionRecipientFailure({ ready: 0, bannedAt: null })).toBe("recipient_not_ready");
});

test.each([0, 1, Date.UTC(2026, 0, 31)])("a present suspension flag %s explains a refused funding predicate", (bannedAt) => {
  expect(selectPromotionRecipientFailure({ ready: 0, bannedAt })).toBe("recipient_suspended");
});
