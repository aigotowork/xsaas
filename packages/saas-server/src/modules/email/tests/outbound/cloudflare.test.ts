/** @aiPurpose Pins transport classification and the localhost remote-binding gate. */
import { beforeEach, describe, expect, test, vi } from "vitest";

const runtime = vi.hoisted(() => ({ local: false, send: vi.fn() }));
vi.mock("server-only", () => ({}));
const { createCloudflareEmailTransport, classifyEmailFailure } = await import("../../outbound/cloudflare");
const sendCloudflareEmail = (value: typeof message) => createCloudflareEmailTransport({ binding: { send: runtime.send }, simulated: runtime.local })(value);
const message = { to: "target@example.org", from: "sender@example.org", subject: "Subject", text: "Message", headers: {} };

beforeEach(() => {
  runtime.local = false;
  runtime.send.mockReset();
});

describe("Cloudflare send boundary", () => {
  test("localhost blocks the binding even if it is remotely capable", async () => {
    runtime.local = true;
    expect(await sendCloudflareEmail(message)).toEqual({ kind: "simulated" });
    expect(runtime.send).not.toHaveBeenCalled();
  });
  test("only a returned provider ID establishes platform acceptance", async () => {
    runtime.send.mockResolvedValueOnce({ messageId: "provider-id" }).mockResolvedValueOnce({});
    expect(await sendCloudflareEmail(message)).toEqual({ kind: "accepted", providerMessageId: "provider-id" });
    expect(await sendCloudflareEmail(message)).toMatchObject({ kind: "unknown" });
  });
  test.each(["E_DELIVERY_FAILED", "E_INTERNAL_SERVER_ERROR", "unrecognized"]) ("ambiguous error %s cannot authorize another send", (code) => {
    expect(classifyEmailFailure({ code, message: "private provider text" })).toMatchObject({ kind: "unknown" });
    expect(JSON.stringify(classifyEmailFailure({ code, message: "private provider text" }))).not.toContain("private");
  });
  test("documented refusal is distinct from an Error without acceptance evidence", () => {
    expect(classifyEmailFailure({ code: "E_RECIPIENT_NOT_ALLOWED" })).toEqual({ kind: "not-accepted", code: "E_RECIPIENT_NOT_ALLOWED", retryAfterSeconds: null });
    expect(classifyEmailFailure({ code: "E_RATE_LIMIT_EXCEEDED" })).toEqual({ kind: "not-accepted", code: "E_RATE_LIMIT_EXCEEDED", retryAfterSeconds: 60 });
    expect(classifyEmailFailure(new Error("connection reset"))).toEqual({ kind: "unknown", code: "EMAIL_TRANSPORT_UNKNOWN" });
  });
});
