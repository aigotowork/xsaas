import { once } from "node:events";
import { request as httpRequest } from "node:http";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

const privateEnvironment = {
  SETUP_GOOGLE_CLIENT: "",
  AUTH_SECRET: "private-config-sentinel-never-return",
  CLOUDFLARE_API_TOKEN: "private-provider-sentinel-never-return",
};

vi.mock("../config.ts", async (importOriginal) => ({
  ...(await importOriginal()),
  readWorkspaceConfig: () => ({
    packageName: "sample-app",
    constantsContent: "",
    wrangler: {},
    localEnv: {},
  }),
}));

import { startSetupWizard } from "../ui/server.ts";
import { SETUP_COMMAND } from "../config.ts";

const TARGET = {
  project: "sample-app",
  domain: "app.example.com",
  repo: "owner/sample-app",
  email: "support@example.com",
  adminEmail: "admin@example.com",
  stripe: false,
};
let wizard;
let token;
let run;

beforeEach(async () => {
  run = vi.fn(async ({ onOutput }) => {
    onOutput("Provider inspection completed. Resolve the remaining inputs.");
    return 2;
  });
  wizard = await startSetupWizard({
    runner: { run, stop: vi.fn() },
    assetsDirectory: fileURLToPath(new URL("../ui/frontend/", import.meta.url)),
    getEnvironment: () => privateEnvironment,
  });
  const page = await fetch(wizard.url);
  const html = await page.text();
  token = html.match(/name="setup-token" content="([^"]+)"/)[1];
});

afterEach(async () => {
  vi.restoreAllMocks();
  const closed = once(wizard.server, "close");
  wizard.stop();
  wizard.server.closeAllConnections();
  await closed;
});

async function request({ path = "/api/jobs", body, headers = {} } = {}) {
  return fetch(wizard.url + path, {
    method: body ? "POST" : "GET",
    headers: {
      "x-setup-token": token,
      origin: wizard.url,
      ...(body ? { "content-type": "application/json" } : {}),
      ...headers,
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
}

async function completed() {
  let job;
  await vi.waitFor(async () => {
    const response = await request({ path: "/api/job" });
    job = (await response.json()).job;
    expect(job.state).not.toBe("running");
  });
  return job;
}

describe("local initialization wizard", () => {
  test("serves protected diagnostics without returning environment values", async () => {
    expect((await fetch(wizard.url + "/api/context")).status).toBe(403);
    const response = await request({ path: "/api/context" });
    const text = await response.text();
    expect(JSON.parse(text).setupCommand).toBe(SETUP_COMMAND);
    expect(text).not.toContain("private-config-sentinel");
    expect(text).not.toContain("private-provider-sentinel");
    expect(JSON.parse(text).inputs).toContainEqual({
      name: "AUTH_SECRET",
      present: true,
    });
    expect(JSON.parse(text).inputs).toContainEqual({
      name: "SETUP_ADMIN_PASSWORD",
      present: false,
    });
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  test("blocks foreign origins, rebinding hosts, arbitrary files and oversized bodies", async () => {
    expect(
      (
        await request({
          body: { action: "check", target: TARGET },
          headers: { origin: "https://elsewhere.example" },
        })
      ).status,
    ).toBe(403);
    const rebindingStatus = await new Promise((resolve, reject) => {
      const request = httpRequest(
        wizard.url + "/api/context",
        { headers: { host: "attacker.example", "x-setup-token": token } },
        (response) => {
          response.resume();
          resolve(response.statusCode);
        },
      );
      request.on("error", reject);
      request.end();
    });
    expect(rebindingStatus).toBe(403);
    expect((await request({ path: "/guide?path=.env" })).status).toBe(404);
    expect((await request({ path: "/guide?path=docs/../.env" })).status).toBe(
      404,
    );
    expect(
      (
        await request({
          body: { action: "check", target: TARGET, extra: "x".repeat(20_000) },
        })
      ).status,
    ).toBe(400);
    expect(run).not.toHaveBeenCalled();
  });

  test("requires successful inspection of the exact target before apply and consumes the plan", async () => {
    expect(
      (await request({ body: { action: "apply", target: TARGET } })).status,
    ).toBe(409);
    expect(
      (
        await request({
          body: {
            action: "check",
            target: { ...TARGET, project: "bad; command" },
          },
        })
      ).status,
    ).toBe(400);
    expect(
      (await request({ body: { action: "check", target: TARGET } })).status,
    ).toBe(202);
    const plan = await completed();
    expect(plan.state).toBe("incomplete");
    expect(run.mock.calls[0][0].args).toEqual([
      "--check",
      "--project",
      TARGET.project,
      "--domain",
      TARGET.domain,
      "--repo",
      TARGET.repo,
      "--email",
      TARGET.email,
      "--admin-email",
      TARGET.adminEmail,
      "--no-stripe",
    ]);
    expect(
      (
        await request({
          body: {
            action: "apply",
            target: { ...TARGET, domain: "other.example.com" },
            planId: plan.id,
          },
        })
      ).status,
    ).toBe(409);
    const response = await request({
      body: {
        action: "apply",
        target: TARGET,
        planId: plan.id,
        adminPassword: "private-bootstrap-sentinel",
      },
    });
    expect(response.status).toBe(202);
    expect(await response.text()).not.toContain("private-bootstrap-sentinel");
    const result = await completed();
    expect(JSON.stringify(result)).not.toContain("private-bootstrap-sentinel");
    expect(run.mock.calls[1][0].adminPassword).toBe(
      "private-bootstrap-sentinel",
    );
    expect(run.mock.calls[1][0].args).not.toContain(
      "private-bootstrap-sentinel",
    );
    expect(
      (
        await request({
          body: { action: "apply", target: TARGET, planId: plan.id },
        })
      ).status,
    ).toBe(409);
  });

  test("does not allow a failed inspection to authorize writes", async () => {
    run.mockResolvedValueOnce(1);
    await request({ body: { action: "check", target: TARGET } });
    const plan = await completed();
    expect(plan.state).toBe("failed");
    expect(
      (
        await request({
          body: { action: "apply", target: TARGET, planId: plan.id },
        })
      ).status,
    ).toBe(409);
  });

  test("requires a new inspection after a reviewed plan expires", async () => {
    await request({ body: { action: "check", target: TARGET } });
    const plan = await completed();
    vi.spyOn(Date, "now").mockReturnValue(plan.finishedAt + 3_600_000);
    expect(
      (
        await request({
          body: { action: "apply", target: TARGET, planId: plan.id },
        })
      ).status,
    ).toBe(409);
    expect(run).toHaveBeenCalledTimes(1);
  });

  test("retains one running job across reconnects and rejects concurrent execution", async () => {
    let finish;
    run.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    await request({ body: { action: "check", target: TARGET } });
    const response = await request({ path: "/api/context" });
    expect((await response.json()).job.state).toBe("running");
    expect(
      (await request({ body: { action: "check", target: TARGET } })).status,
    ).toBe(409);
    finish(0);
    expect((await completed()).state).toBe("ready");
    expect(run).toHaveBeenCalledTimes(1);
  });

  test("opens preparation tutorials as parsed Markdown without executing embedded content", async () => {
    const response = await request({
      path: "/guide?path=docs/getting-started/preparation.md",
    });
    expect(response.status).toBe(200);
    const data = await response.json();
    expect(data.tree.type).toBe("root");
    expect(data.tree.children.some((node) => node.type === "table")).toBe(true);
    for (const path of [
      "docs/README.md",
      "docs/getting-started/services/README.md",
    ]) {
      const index = await request({ path: `/guide?path=${path}` });
      expect(index.status).toBe(200);
      expect((await index.json()).tree.type).toBe("root");
    }
  });
});
