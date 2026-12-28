import { expect, it, vi } from "vitest";
import { createMeasurementProtocolTransport } from "../measurement-protocol";

vi.mock("server-only", () => ({}));
const PAYLOAD = { client_id: "123.456", timestamp_micros: 1_790_000_000_000_000, events: [{ name: "login" as const, params: { method: "password" as const } }] };

it("posts the original payload with manual redirects and an abort signal", async () => {
  const request = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 302 }));
  const transport = createMeasurementProtocolTransport({ request });
  expect(request).not.toHaveBeenCalled();
  expect(await transport.send({ measurementId: "G-TEST123456", apiSecret: "private-value", payload: PAYLOAD })).toBe(302);
  const [input, init] = request.mock.calls[0];
  expect(String(input)).toContain("measurement_id=G-TEST123456");
  expect(init).toMatchObject({ method: "POST", redirect: "manual", body: JSON.stringify(PAYLOAD) });
  expect(init?.signal).toBeInstanceOf(AbortSignal);
});

it("never exposes a provider error containing the MP credential URL", async () => {
  const request = vi.fn<typeof fetch>().mockRejectedValue(new Error("fetch https://google-analytics.com/mp/collect?api_secret=private-value"));
  const transport = createMeasurementProtocolTransport({ request });
  await expect(transport.send({ measurementId: "G-TEST123456", apiSecret: "private-value", payload: PAYLOAD }))
    .rejects.toThrow("Analytics transport outcome unknown");
  await transport.send({ measurementId: "G-TEST123456", apiSecret: "private-value", payload: PAYLOAD }).catch((error: unknown) => {
    expect(String(error)).not.toContain("private-value");
  });
});
