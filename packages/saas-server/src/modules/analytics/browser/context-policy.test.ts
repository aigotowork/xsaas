/** @aiPurpose Pin the finite auth transition rule independently from tag/server transport. */
import { describe, expect, it } from "vitest";
import { selectBrowserAccountTransition } from "./context-policy";

describe("browser attribution account transitions", () => {
  it("retains anonymous registration/login context for the trusted first-account binding", () => {
    expect(selectBrowserAccountTransition({ previousAccount: null, nextAccount: "first-account" })).toBe("bind");
    expect(selectBrowserAccountTransition({ previousAccount: "first-account", nextAccount: "first-account" })).toBe("retain");
  });

  it("revokes context on logout and direct cross-account switch", () => {
    expect(selectBrowserAccountTransition({ previousAccount: "first-account", nextAccount: null })).toBe("revoke");
    expect(selectBrowserAccountTransition({ previousAccount: "first-account", nextAccount: "second-account" })).toBe("revoke");
    expect(selectBrowserAccountTransition({ previousAccount: null, nextAccount: null })).toBe("retain");
  });
});
