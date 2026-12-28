import "server-only";
import type { AnalyticsTransport } from "../server/ports";
import { ANALYTICS_DELIVERY } from "../policy/index";

const MEASUREMENT_PROTOCOL_ENDPOINT = "https://www.google-analytics.com/mp/collect";

export function createMeasurementProtocolTransport({ request }: { request: typeof fetch }): AnalyticsTransport {
  return {
    async send({ measurementId, apiSecret, payload }) {
      const url = new URL(MEASUREMENT_PROTOCOL_ENDPOINT);
      url.searchParams.set("measurement_id", measurementId);
      url.searchParams.set("api_secret", apiSecret);
      try {
        // Never forward the MP secret through a redirect or include its URL in an error.
        const response = await request(url, { method: "POST", headers: { "content-type": "application/json" },
          redirect: "manual", body: JSON.stringify(payload), signal: AbortSignal.timeout(ANALYTICS_DELIVERY.timeoutMs) });
        return response.status;
      } catch {
        throw new Error("Analytics transport outcome unknown");
      }
    },
  };
}
