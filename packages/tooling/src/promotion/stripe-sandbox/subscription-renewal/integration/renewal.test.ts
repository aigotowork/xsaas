import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, test, vi } from "vitest";
import { clockTransportFixture } from "../fixtures";
import * as provider from "../provider";
import { resumeSandboxRenewal } from "./renewal";

const directories: string[] = [];
afterEach(async () => {
  vi.restoreAllMocks();
  await Promise.all(directories.splice(0).map((path) => rm(path, { recursive: true, force: true })));
});

test("fresh run persists attach/boundary/maturity and a retry resumes only maturity", async () => {
  const fixture = await setup();
  const first = await resumeSandboxRenewal(fixture);
  expect(first.settled.purpose).toBe("maturity");
  expect(fixture.writes.map((write) => write.key?.split(":").at(-1))).toEqual(["attach", "advance", "maturity"]);
  expect(fixture.attachments).toHaveLength(1);
  const before = fixture.writes.length;
  fixture.waited.splice(0);
  const again = await resumeSandboxRenewal(fixture);
  expect(again.settled).toEqual(first.settled);
  expect(fixture.waited).toEqual([join(fixture.directory, "p2-renewal-maturity.command.json")]);
  expect(fixture.writes).toHaveLength(before);
  expect(fixture.attachments).toHaveLength(1);
});

test.each([false, true])("lost attachment response advancing=%s recovers the saved initial time and same original clock", async (advancing) => {
  const fixture = await setup();
  fixture.control.attachAsAdvancing = advancing;
  const commandPath = join(fixture.directory, "p2-clock-attach.command.json");
  const saved = await provider.prepareSandboxSubscriptionClock({ ...fixture, commandPath,
    frozenTimeSeconds: Math.floor(Date.now() / 1000) + 250 });
  fixture.control.loseReply = true;
  await expect(provider.attachSandboxSubscriptionClock({ ...fixture, commandPath })).rejects.toThrow();
  await resumeSandboxRenewal(fixture);
  expect(JSON.parse(await readFile(commandPath, "utf8"))).toEqual(saved);
  expect(fixture.writes.filter((write) => write.path === "/v1/test_helpers/test_clocks")).toHaveLength(1);
});

test("pending attachment is observed before the first boundary is saved or advanced", async () => {
  const fixture = await setup();
  fixture.control.attachAsAdvancing = true;
  const originalWait = fixture.waitAttachment;
  fixture.waitAttachment = async (input) => {
    expect(input.attachment.state).toBe("pending");
    for (let attempt = 0; attempt < 3; attempt += 1) {
      await expect(readFile(join(fixture.directory, "p2-renewal-boundary.command.json"), "utf8")).rejects.toMatchObject({ code: "ENOENT" });
      expect(fixture.writes.map((write) => write.key?.split(":").at(-1))).toEqual(["attach"]);
      expect(await provider.observeSandboxClockAttachment({ ...fixture, commandPath: input.commandPath, clockId: input.attachment.clock.id }))
        .toMatchObject({ state: "pending", clock: { id: input.attachment.clock.id } });
    }
    return originalWait(input);
  };
  await resumeSandboxRenewal(fixture);
  expect(fixture.attachments.map((attachment) => attachment.state)).toEqual(["pending"]);
  const saved = JSON.parse(await readFile(join(fixture.directory, "p2-clock-attach.command.json"), "utf8"));
  const boundary = JSON.parse(await readFile(join(fixture.directory, "p2-renewal-boundary.command.json"), "utf8"));
  expect(boundary).toMatchObject({ clockId: fixture.control.clock!.id, baselineTimeSeconds: saved.frozenTimeSeconds, frozenTimeSeconds: fixture.end });
  expect(fixture.writes.map((write) => write.key?.split(":").at(-1))).toEqual(["attach", "advance", "maturity"]);
});

test("exhausted pending wait retains the original command and retry observes it without another create", async () => {
  const fixture = await setup();
  fixture.control.attachAsAdvancing = true;
  const originalWait = fixture.waitAttachment;
  fixture.waitAttachment = async (input) => {
    expect(await provider.observeSandboxClockAttachment({ ...fixture, commandPath: input.commandPath, clockId: input.attachment.clock.id }))
      .toMatchObject({ state: "pending" });
    throw new Error("bounded_attachment_wait_exhausted");
  };
  await expect(resumeSandboxRenewal(fixture)).rejects.toThrow("bounded_attachment_wait_exhausted");
  const commandPath = join(fixture.directory, "p2-clock-attach.command.json");
  const saved = await readFile(commandPath, "utf8");
  await expect(readFile(join(fixture.directory, "p2-renewal-boundary.command.json"), "utf8")).rejects.toMatchObject({ code: "ENOENT" });
  expect(fixture.writes.map((write) => write.key?.split(":").at(-1))).toEqual(["attach"]);
  fixture.waitAttachment = originalWait;
  await resumeSandboxRenewal(fixture);
  expect(await readFile(commandPath, "utf8")).toBe(saved);
  expect(fixture.writes.filter((write) => write.path === "/v1/test_helpers/test_clocks")).toHaveLength(1);
});

test("already-ready original attachment recovery prepares its boundary without another create", async () => {
  const fixture = await setup();
  const commandPath = join(fixture.directory, "p2-clock-attach.command.json");
  await provider.prepareSandboxSubscriptionClock({ ...fixture, commandPath, frozenTimeSeconds: Math.floor(Date.now() / 1000) + 250 });
  const original = await provider.attachSandboxSubscriptionClock({ ...fixture, commandPath });
  await resumeSandboxRenewal(fixture);
  expect(fixture.attachments).toMatchObject([{ state: "ready", recovered: true, clock: { id: original.clock.id }, command: original.command }]);
  expect(fixture.writes.filter((write) => write.path === "/v1/test_helpers/test_clocks")).toHaveLength(1);
});

test.each(["owner", "target"])("pending recovery refuses wrong %s without saving or advancing a boundary", async (kind) => {
  const fixture = await setup();
  fixture.control.attachAsAdvancing = true;
  const commandPath = join(fixture.directory, "p2-clock-attach.command.json");
  const command = await provider.prepareSandboxSubscriptionClock({ ...fixture, commandPath, frozenTimeSeconds: Math.floor(Date.now() / 1000) + 250 });
  await provider.attachSandboxSubscriptionClock({ ...fixture, commandPath });
  if (kind === "owner") {
    fixture.origin.subscription.test_clock = "clock_foreign";
  } else {
    fixture.control.clock!.status_details.advancing!.target_frozen_time += 1;
  }
  await expect(resumeSandboxRenewal(fixture)).rejects.toThrow("sandbox_subscription_evidence:attachment_");
  await expect(readFile(join(fixture.directory, "p2-renewal-boundary.command.json"), "utf8")).rejects.toMatchObject({ code: "ENOENT" });
  expect(JSON.parse(await readFile(commandPath, "utf8"))).toEqual(command);
  expect(fixture.writes).toHaveLength(1);
});

test("accepted finalization interruption resumes finalization rather than attachment/boundary", async () => {
  const fixture = await setup();
  fixture.evidence.invoice.status = "draft";
  fixture.evidence.invoice.status_transitions.paid_at = null;
  fixture.evidence.invoice.automatically_finalizes_at = fixture.end + 2700;
  const originalReady = fixture.waitReady;
  let interrupted = false;
  fixture.waitReady = async (path) => {
    await originalReady(path);
    if (!interrupted && path.endsWith("p2-renewal-finalization.command.json")) {
      interrupted = true;
      throw new Error("interrupted_after_finalization_accepted");
    }
  };
  await expect(resumeSandboxRenewal(fixture)).rejects.toThrow("interrupted_after_finalization");
  fixture.waited.splice(0);
  const firstWrites = fixture.writes.length;
  const result = await resumeSandboxRenewal(fixture);
  expect(fixture.waited[0]).toBe(join(fixture.directory, "p2-renewal-finalization.command.json"));
  expect(fixture.writes.slice(firstWrites).map((write) => write.key?.split(":").at(-1))).toEqual(["maturity"]);
  expect(result.settled.frozenTimeSeconds).toBe(fixture.end + 2700 + 120);
});

test.each(["foreign_scope", "missing_attach", "missing_boundary", "corrupt_command"])("refuses %s before provider reads or writes", async (kind) => {
  const fixture = await setup();
  await resumeSandboxRenewal(fixture);
  const maturityPath = join(fixture.directory, "p2-renewal-maturity.command.json");
  if (kind === "foreign_scope") {
    fixture.scope = { ...fixture.scope, customerId: "cus_foreign" };
  } else if (kind === "corrupt_command") {
    await writeFile(maturityPath, "{broken");
  } else {
    await rm(join(fixture.directory, kind === "missing_attach" ? "p2-clock-attach.command.json" : "p2-renewal-boundary.command.json"));
  }
  const reads = fixture.requests.length;
  const writes = fixture.writes.length;
  await expect(resumeSandboxRenewal(fixture)).rejects.toThrow();
  expect(fixture.requests).toHaveLength(reads);
  expect(fixture.writes).toHaveLength(writes);
});

test("a cleaned-up run cannot create a replacement clock for the already-bound Customer", async () => {
  const fixture = await setup();
  await resumeSandboxRenewal(fixture);
  for (const name of ["p2-clock-attach.command.json", "p2-renewal-boundary.command.json", "p2-renewal-maturity.command.json"]) {
    await rm(join(fixture.directory, name));
  }
  const writes = fixture.writes.length;
  await expect(resumeSandboxRenewal(fixture)).rejects.toThrow("already_clock_bound");
  expect(fixture.writes).toHaveLength(writes);
});

async function setup() {
  const directory = await mkdtemp(join(tmpdir(), "p2-resume-unit-"));
  directories.push(directory);
  const fixture = clockTransportFixture();
  const waited: string[] = [];
  const attachments: provider.SandboxClockAttachment[] = [];
  // These tests cover orchestration; provider money/event proof retains its independently tested implementation.
  vi.spyOn(provider, "readSandboxSubscriptionRenewal").mockImplementation(async ({ advance }) => ({
    ...fixture.evidence, clock: fixture.control.clock!, advance,
  }));
  return { ...fixture, directory, waited, attachments,
    waitAttachment: async ({ commandPath, attachment }: { commandPath: string; attachment: provider.SandboxClockAttachment }) => {
      attachments.push(attachment);
      if (attachment.state === "ready") {
        return attachment;
      }
      fixture.control.clock = { ...fixture.control.clock!, status: "ready", frozen_time: attachment.command.frozenTimeSeconds, status_details: {} };
      return provider.observeSandboxClockAttachment({ stripe: fixture.stripe, commandPath, clockId: attachment.clock.id });
    },
    waitReady: async (commandPath: string) => {
      waited.push(commandPath);
      expect((await provider.advanceSandboxRenewalClock({ stripe: fixture.stripe, commandPath })).clock.status).toBe("ready");
    },
    waitPaid: async () => {
      const invoice = fixture.evidence.invoice;
      if (invoice.status === "draft") {
        invoice.status = "paid";
        invoice.status_transitions.paid_at = fixture.control.clock!.frozen_time;
      }
      return invoice;
    } };
}
