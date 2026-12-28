import { describe, expect, expectTypeOf, test } from "vitest";
import { ActionError, type ActionErrorMessage, type ActionErrorMessageKey, type ActionErrorMessageParams } from "./action-error";

describe("ActionError wire compatibility", () => {
  test("retains the code, key and serializable params for centralized translation", () => {
    const error = new ActionError("CONFLICT", { key: "Client.Dashboard.Teams.errorJoinLimit", params: { max: 4 } });
    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe("ActionError");
    expect(error.code).toBe("CONFLICT");
    expect(error.message).toBe('Client.Dashboard.Teams.errorJoinLimit {"max":4}');
    expect(JSON.parse(JSON.stringify(error))).toEqual({
      name: "ActionError", code: "CONFLICT", messageKey: "Client.Dashboard.Teams.errorJoinLimit", messageParams: { max: 4 },
    });
    // Wrapping the catalog union keeps expect-type's identity check from comparing every key pair.
    expectTypeOf(error).pick("messageKey").toEqualTypeOf<{ readonly messageKey?: ActionErrorMessageKey }>();
    expectTypeOf(error.messageParams).toEqualTypeOf<ActionErrorMessageParams | undefined>();
  });

  test("preserves messages without interpolation and legacy translated strings", () => {
    const keyed = new ActionError("NOT_AUTHORIZED", { key: "Client.Errors.notAuthenticated" });
    expect(keyed.message).toBe("Client.Errors.notAuthenticated");
    expect(keyed.messageParams).toBeUndefined();
    const legacy = new ActionError("CONFLICT", "Already translated");
    expect(legacy.message).toBe("Already translated");
    expect(legacy.messageKey).toBeUndefined();
    expect(legacy.messageParams).toBeUndefined();
  });

  test("preserves the broad record forwarded by token and transport adapters", () => {
    const message: ActionErrorMessage = { key: "Client.Dashboard.Teams.errorJoinLimit", params: { max: 4 } };
    const error = forward(message);
    expect(error.messageParams).toEqual({ max: 4 });
    expect(error.code).toBe("CONFLICT");
  });
});

function forward(message: ActionErrorMessage): ActionError {
  return new ActionError<string>("CONFLICT", message);
}
