/** @aiPurpose Write private listener and payment evidence without replacing failed or ambiguous observations. */
import { readFile, rename, writeFile } from "node:fs/promises";
import { STRIPE_SANDBOX_API_VERSION, writeEventEvidence } from "./manifest.mjs";

const LISTENER_SNAPSHOT_INTERVAL_MS = 250;

/** @aiUsage Read original scoped payment observations and retain listener forwarding results. */
export async function writeObservedPaymentEvidence({ input, listener, paymentPath, eventEvidencePath }) {
  let payment;
  try {
    payment = JSON.parse(await readFile(paymentPath, "utf8"));
  } catch {
    fail({ code: "payment_observation_unreadable" });
  }
  if (payment.runId !== input.runId || payment.accountId !== input.accountId || payment.mode !== "test"
    || !Array.isArray(payment.assets) || payment.assets.length === 0) {
    fail({ code: "payment_observation_scope_mismatch" });
  }
  const eventId = payment.eventId;
  const forwardStatuses = listenerCaptureStatuses({ listener, eventId });
  const observation = {
    eventId,
    paymentId: payment.paymentId,
    paymentIntentId: payment.paymentIntentId ?? null,
    invoiceId: payment.invoiceId ?? null,
    subscriptionId: payment.subscriptionId ?? null,
    providerPaymentStatus: payment.providerPaymentStatus,
    providerActual: payment.providerActual,
    nativeActual: payment.nativeActual,
    quoteComparison: payment.quoteComparison,
  };
  await writeEventEvidence({ path: eventEvidencePath, value: {
    schemaVersion: 1,
    runId: input.runId,
    accountId: input.accountId,
    mode: "test",
    apiVersion: input.apiVersion,
    product: input.product,
    purchaseId: payment.purchaseId,
    checkoutSessionId: payment.checkoutSessionId,
    paymentEvidence: "paid",
    originalEventIds: [eventId],
    delivery: {
      eventId,
      received: listener.capture.events.some((event) => event.id === eventId),
      forwardStatuses,
    },
    localEvidence: {
      paymentFactEventIds: [eventId],
      sourceIds: payment.assets.map((asset) => asset.sourceRecordId),
      fulfillmentIds: payment.assets.map((asset) => asset.fulfillmentId),
      grantIds: payment.assets.map((asset) => asset.grantId),
      rewardIds: [],
      refundEventIds: [],
      reversalIds: [],
    },
    paymentObservation: observation,
    subscription: null,
  } });
}

/** @aiUsage Publish serialized private snapshots; await the returned stop function during finalization. */
export function startLiveListenerEvidence({ path, listener, runId, accountId }) {
  let writes = Promise.resolve();
  let failure;
  const publish = () => {
    const value = structuredClone({ schemaVersion: 1, runId, accountId, mode: "test",
      apiVersion: STRIPE_SANDBOX_API_VERSION, phase: "active", observedAt: Date.now(),
      events: listener.capture.events, forwards: listener.capture.forwards });
    writes = writes.then(async () => {
      await writeFile(path + ".pending", JSON.stringify(value, null, 2) + "\n", { encoding: "utf8", mode: 0o600 });
      await rename(path + ".pending", path);
    }).catch((error) => { failure ??= error; });
  };
  publish();
  const timer = setInterval(publish, LISTENER_SNAPSHOT_INTERVAL_MS);
  return async () => {
    clearInterval(timer);
    publish();
    await writes;
    if (failure) {
      throw failure;
    }
  };
}

function listenerCaptureStatuses({ listener, eventId }) {
  return listener.capture.forwards.filter((forward) => forward.eventId === eventId).map((forward) => forward.status);
}

/** @aiUsage Flush observed listener lines and create the final private evidence file once. */
export async function writeListenerEvidence({ path, listener, runId, accountId }) {
  listener.flush();
  const value = {
    schemaVersion: 1,
    runId,
    accountId,
    mode: "test",
    apiVersion: STRIPE_SANDBOX_API_VERSION,
    ready: Boolean(listener.webhookSecret),
    startedAt: listener.capture.startedAt,
    stoppedAt: new Date().toISOString(),
    events: listener.capture.events,
    forwards: listener.capture.forwards,
  };
  await writePrivateJson({ path, value });
}

/** @aiUsage Create a new private evidence file exclusively; never overwrite a prior result. */
export async function writePrivateJson({ path, value }) {
  try {
    await writeFile(path, `${JSON.stringify(value, null, 2)}\n`, { encoding: "utf8", mode: 0o600, flag: "wx" });
  } catch {
    fail({ code: "private_evidence_write_failed" });
  }
}

/** @aiUsage Throw the stable runner failure code without logging secret-bearing error details. */
export function fail({ code }) {
  throw Object.assign(new Error(code), { code });
}
