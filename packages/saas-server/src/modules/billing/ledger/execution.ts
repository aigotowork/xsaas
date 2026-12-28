/** @aiPurpose Own exact command replay and optimistic financial replanning without database dependencies. */
import "server-only";
import type { BillingLedgerRepo, BillingLedgerIntent } from "@xsaas/saas-server/modules/billing/repository/index.ts";
import type { BillingCommand, BillingEventWrite, CommitInput, LedgerResult } from "./contracts";
import { canonical, validateCommand } from "./values";

const MAX_ATTEMPTS = 12;
export interface MutationPlan<T> { writes: BillingLedgerIntent[]; result: LedgerResult<T> }
export interface LedgerContext {
  repo: BillingLedgerRepo;
  now(): number;
  lookup<T>(input: { method: string; input: BillingCommand }): Promise<LedgerResult<T> | null>;
  execute<T>(input: { method: string; input: BillingCommand; plan(): Promise<MutationPlan<T>> }): Promise<LedgerResult<T>>;
}
export function createLedgerContext({ repo, now = Date.now }: { repo: BillingLedgerRepo; now?: () => number }): LedgerContext {
  async function lookup<T>({ method, input }: { method: string; input: BillingCommand }): Promise<LedgerResult<T> | null> {
    validateCommand(input);
    const recorded = await repo.readCommand({ target: input.target, requestKey: input.requestKey });
    if (!recorded) {
      return null;
    }
    const measured = recorded.input as CommitInput;
    const command = method === "commit" && recorded.method === "commit" ? { actualUsage: measured.actualUsage, charges: measured.charges, ...input } : input;
    return canonical({ method: recorded.method, input: recorded.input }) === canonical({ method, input: command })
      ? recorded.result as LedgerResult<T> : { ok: false, code: "request_conflict" };
  }
  async function execute<T>({ method, input, plan }: { method: string; input: BillingCommand; plan(): Promise<MutationPlan<T>> }): Promise<LedgerResult<T>> {
    validateCommand(input);
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      const existing = await lookup<T>({ method, input });
      if (existing !== null) {
        return existing;
      }
      const mutation = await plan();
      const intents = [...mutation.writes];
      if (!mutation.result.ok) {
        intents.push(eventIntent({ input, type: "billing." + mutation.result.code, now: now(), change: { kind: "declined", code: mutation.result.code } }));
      }
      if (await repo.commitCommand({ method, input, intents, result: mutation.result, now: now() }) === "committed") {
        return mutation.result;
      }
    }
    throw new Error("billing_contention: retry the same requestKey");
  }
  return { repo, now, lookup, execute };
}
export function eventIntent(input: Omit<BillingEventWrite, "eventId"> & { eventId?: string }): BillingLedgerIntent {
  return { kind: "event", event: { ...input, eventId: input.eventId ?? crypto.randomUUID() } };
}
