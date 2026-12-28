import { once } from "node:events";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

vi.mock("../config.ts", async (original) => ({
  ...(await original()),
  readWorkspaceConfig: () => ({
    packageName: "operator-demo",
    constantsContent: "",
    wrangler: {},
    localEnv: {},
  }),
}));

import { startSetupWizard } from "../ui/server.ts";
import { createPreparationActions } from "../ui/preparation.ts";

const TARGET = {
  project: "operator-demo",
  domain: "operator.example.com",
  repo: "owner/operator-demo",
  email: "support@example.com",
  adminEmail: "admin@example.com",
  stripe: false,
};
const REPORT = {
  version: 1,
  phase: "check",
  status: "incomplete",
  administrator: { status: "unknown", code: "schema-missing", needsPassword: false },
  findings: [{ id: "queue", code: "queue.metadata", kind: "automatic", status: "pending", args: {} }],
};
let wizard;
let token;
let preparation;

beforeEach(async () => {
  preparation = createPreparationActions({
    getEnvironment: () => ({}),
    runner: {
      run: ({ signal, onOutput }) => new Promise((resolve) => {
        onOutput("Browser authorization is awaiting the operator.\n");
        signal.addEventListener("abort", () => resolve(130), { once: true });
      }),
    },
  });
  wizard = await startSetupWizard({
    getEnvironment: () => ({}),
    runner: {
      run: async ({ onReport, onOutput }) => {
        onOutput("Original provider diagnostics remain available separately.\n");
        onReport?.(structuredClone(REPORT));
        return 2;
      },
      stop: () => {},
    },
    preparation,
    settings: { handle: () => ({ status: 200, data: { file: ".env", settings: [], scope: {} } }) },
    assetsDirectory: fileURLToPath(new URL("../ui/frontend/", import.meta.url)),
  });
  const html = await (await fetch(wizard.url)).text();
  token = html.match(/name="setup-token" content="([^"]+)"/)[1];
});

afterEach(async () => {
  const closed = once(wizard.server, "close");
  wizard.stop();
  wizard.server.closeAllConnections();
  await closed;
});

async function request({ path = "/api/jobs", body } = {}) {
  return fetch(wizard.url + path, {
    method: body ? "POST" : "GET",
    headers: {
      origin: wizard.url,
      "x-setup-token": token,
      ...(body ? { "content-type": "application/json" } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
}

async function inspect() {
  expect((await request({ body: { action: "check", target: TARGET } })).status).toBe(202);
  let context;
  await vi.waitFor(async () => {
    context = await (await request({ path: "/api/context" })).json();
    expect(context.job.state).toBe("incomplete");
  });
  return context;
}

test("retains native findings and invalidates reviewed plans when local settings are saved", async () => {
  const checked = await inspect();
  expect(checked.job.report).toEqual(REPORT);
  expect(checked.planId).toBe(checked.job.id);

  expect((await request({ path: "/api/settings", body: { updates: [{ name: "HTTPS_PROXY", operation: "clear" }] } })).status).toBe(200);
  const changed = await (await request({ path: "/api/context" })).json();
  expect(changed.planId).toBeUndefined();
  expect(changed.job.report.administrator.needsPassword).toBe(false);
  expect((await request({ body: { action: "apply", target: TARGET, planId: checked.planId } })).status).toBe(409);
  expect((await inspect()).planId).toBeDefined();
});

test("preparation authorization can reconnect and cancel while setup and settings writes wait", async () => {
  const started = await request({ path: "/api/preparation", body: { action: "wrangler-login" } });
  expect(started.status).toBe(202);
  const { job } = await started.json();
  const reconnected = await (await request({ path: "/api/preparation" })).json();
  expect(reconnected.job.id).toBe(job.id);
  expect((await request({ body: { action: "check", target: TARGET } })).status).toBe(409);
  expect((await request({ path: "/api/settings", body: { updates: [] } })).status).toBe(409);
  const cancelled = await (await request({ path: "/api/preparation/cancel", body: { jobId: job.id } })).json();
  expect(cancelled.job.state).toBe("cancelled");
  expect((await inspect()).job.state).toBe("incomplete");
});
