import { ORPCError, ValidationError } from "@orpc/server";
import { expect, test, vi } from "vitest";
import { ActionError } from "./action-error";
import { normalizeContractError } from "./contract-error";

vi.mock("server-only", () => ({}));

test("native BAD_REQUEST wrapping an unknown decoding I/O fault preserves its original identity and stack", () => {
  const cause = new TypeError("native ownership failed");
  const error = new ORPCError("BAD_REQUEST", { cause });
  expect(normalizeContractError({ error, operationId: "read" })).toBe(cause);
});

test("native validation and malformed syntax stay input refusals while output validation discards its result", () => {
  const invalid = new ValidationError({ message: "invalid", issues: [], data: "secret-value" });
  for (const cause of [invalid, new SyntaxError("private-input")]) {
    expect(normalizeContractError({ error: new ORPCError("BAD_REQUEST", { cause }), operationId: "read" })).toBeInstanceOf(ActionError);
  }
  const failure = normalizeContractError({ error: new ORPCError("INTERNAL_SERVER_ERROR", { cause: invalid }), operationId: "read" });
  expect(failure).not.toHaveProperty("cause");
  expect(failure.message).not.toContain("secret-value");
});
