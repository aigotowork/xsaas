/** @aiPurpose Verify normal shared membership deadlines and permanent personal membership authority with the native selector. */
import { expect, test, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { isMembershipCurrentlyActive } = await import("@xsaas/saas-server/modules/teams/policy/index.ts");
const NOW = Date.UTC(2026, 10, 1, 12);
const membershipCases = [
  { name: "shared active without deadline", isActive: 1, expiresAt: null, personalOwnerId: null, expected: true },
  { name: "shared one millisecond before deadline", isActive: true, expiresAt: new Date(NOW + 1), personalOwnerId: null, expected: true },
  { name: "shared exactly at deadline", isActive: 1, expiresAt: new Date(NOW), personalOwnerId: null, expected: false },
  { name: "shared after deadline", isActive: 1, expiresAt: new Date(NOW - 1), personalOwnerId: null, expected: false },
  { name: "shared inactive without deadline", isActive: 0, expiresAt: null, personalOwnerId: null, expected: false },
  { name: "shared inactive before deadline", isActive: false, expiresAt: new Date(NOW + 1), personalOwnerId: null, expected: false },
  { name: "personal active permanent membership", isActive: 1, expiresAt: null, personalOwnerId: "owner", expected: true },
  { name: "personal inactive permanent membership", isActive: 0, expiresAt: null, personalOwnerId: "owner", expected: false },
  { name: "personal membership cannot be temporary", isActive: 1, expiresAt: new Date(NOW + 1), personalOwnerId: "owner", expected: false },
];

test.each(membershipCases)("PB-PERM-08 native membership boundary: $name", ({ expected, ...membership }) => {
  expect(isMembershipCurrentlyActive({ ...membership, now: new Date(NOW) })).toBe(expected);
});

test("PB-PERM-08 a shared membership expires, remains expired on repeat, and recovers only after an explicit extension", () => {
  const membership = { isActive: 1, personalOwnerId: null, expiresAt: new Date(NOW + 1000) };
  expect(isMembershipCurrentlyActive({ ...membership, now: new Date(NOW) })).toBe(true);
  const now = new Date(NOW + 1000);
  expect(isMembershipCurrentlyActive({ ...membership, now })).toBe(false);
  expect(isMembershipCurrentlyActive({ ...membership, now })).toBe(false);
  membership.expiresAt = new Date(NOW + 2000);
  expect(isMembershipCurrentlyActive({ ...membership, now })).toBe(true);
  membership.isActive = 0;
  expect(isMembershipCurrentlyActive({ ...membership, now })).toBe(false);
  membership.isActive = 1;
  expect(isMembershipCurrentlyActive({ ...membership, now })).toBe(true);
});
