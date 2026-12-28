/** @aiPurpose Resume the original run's highest saved clock command without reattaching or choosing replacement targets. */
import { join } from "node:path";
import type Stripe from "stripe";
import { canonical } from "@xsaas/saas-server/modules/billing/ledger/values.ts";
import { attachSandboxSubscriptionClock, prepareSandboxSubscriptionClock, prepareSandboxRenewalAdvance,
  prepareSandboxRenewalSettlement, readSandboxClockCommand, readSandboxSubscriptionRenewal,
  type SandboxClockAttachment, type SandboxClockCommand } from "../provider";
import type { SandboxSubscriptionScope } from "../evidence";

const INITIAL_CLOCK_LEAD_SECONDS = 300;
const COMMAND_FILES = { attach: "p2-clock-attach.command.json", boundary: "p2-renewal-boundary.command.json",
  finalization: "p2-renewal-finalization.command.json", maturity: "p2-renewal-maturity.command.json" };

export async function resumeSandboxRenewal({ stripe, scope, directory, waitAttachment, waitReady, waitPaid }: {
  stripe: Stripe; scope: SandboxSubscriptionScope; directory: string;
  waitAttachment: (input: { commandPath: string; attachment: SandboxClockAttachment }) => Promise<SandboxClockAttachment>;
  waitReady: (commandPath: string) => Promise<void>; waitPaid: (invoiceId: string) => Promise<Stripe.Invoice>;
}) {
  const paths = Object.fromEntries(Object.entries(COMMAND_FILES).map(([phase, name]) => [phase, join(directory, name)])) as Record<keyof typeof COMMAND_FILES, string>;
  const [attach, savedBoundary, finalization, maturity] = await Promise.all([
    readSandboxClockCommand(paths.attach), readSandboxClockCommand(paths.boundary),
    readSandboxClockCommand(paths.finalization), readSandboxClockCommand(paths.maturity),
  ]);
  assertSavedScope({ scope, attach, boundary: savedBoundary, finalization, maturity });
  const boundary = savedBoundary ?? await attachAndPrepareBoundary({ stripe, scope, paths, attach, waitAttachment });
  let settled = maturity ?? finalization ?? boundary;
  await waitReady(paths[maturity ? "maturity" : finalization ? "finalization" : "boundary"]);
  const invoices = await stripe.invoices.list({ subscription: scope.subscriptionId, customer: scope.customerId, limit: 3 });
  check(!invoices.has_more && invoices.data.length === 2 && invoices.data.some((invoice) => invoice.id === scope.firstInvoiceId), "exact_invoice_population");
  const renewal = invoices.data.find((invoice) => invoice.id !== scope.firstInvoiceId)!;
  check(!settled.renewalInvoiceId || settled.renewalInvoiceId === renewal.id, "saved_invoice_changed");
  if (!maturity && !finalization && renewal.status === "draft") {
    settled = await prepareSandboxRenewalSettlement({ stripe, boundary, commandPath: paths.finalization, purpose: "finalization" });
    await waitReady(paths.finalization);
  }
  const paid = await waitPaid(renewal.id);
  check(paid.id === renewal.id && paid.status === "paid" && paid.status_transitions.paid_at, "original_paid_invoice_required");
  const clock = await stripe.testHelpers.testClocks.retrieve(boundary.clockId!);
  if (!maturity && clock.frozen_time < paid.status_transitions.paid_at + 120) {
    settled = await prepareSandboxRenewalSettlement({ stripe, boundary, commandPath: paths.maturity, purpose: "maturity" });
    await waitReady(paths.maturity);
  }
  const provider = await readSandboxSubscriptionRenewal({ stripe, scope, advance: settled });
  return { settled, renewalInvoiceId: renewal.id, provider };
}

async function attachAndPrepareBoundary({ stripe, scope, paths, attach, waitAttachment }: {
  stripe: Stripe; scope: SandboxSubscriptionScope; paths: Record<keyof typeof COMMAND_FILES, string>; attach: SandboxClockCommand | null;
  waitAttachment: (input: { commandPath: string; attachment: SandboxClockAttachment }) => Promise<SandboxClockAttachment>;
}) {
  await prepareSandboxSubscriptionClock({ stripe, scope, commandPath: paths.attach,
    frozenTimeSeconds: attach?.frozenTimeSeconds ?? Math.floor(Date.now() / 1000) + INITIAL_CLOCK_LEAD_SECONDS });
  const attachment = await attachSandboxSubscriptionClock({ stripe, commandPath: paths.attach });
  const ready = await waitAttachment({ commandPath: paths.attach, attachment });
  check(ready.state === "ready" && ready.clock.id === attachment.clock.id
    && canonical(ready.command) === canonical(attachment.command), "attachment_not_ready");
  return prepareSandboxRenewalAdvance({ stripe, attachment: ready, commandPath: paths.boundary });
}

function assertSavedScope({ scope, attach, boundary, finalization, maturity }: {
  scope: SandboxSubscriptionScope; attach: SandboxClockCommand | null; boundary: SandboxClockCommand | null;
  finalization: SandboxClockCommand | null; maturity: SandboxClockCommand | null;
}) {
  for (const command of [attach, boundary, finalization, maturity]) {
    check(!command || canonical(command.scope) === canonical(scope), "saved_scope_changed");
  }
  check(!attach || attach.phase === "attach", "saved_phase_changed");
  check(!boundary || attach && boundary.phase === "advance" && !boundary.purpose
    && boundary.baselineTimeSeconds === attach.frozenTimeSeconds, "saved_boundary_changed");
  for (const [command, purpose] of [[finalization, "finalization"], [maturity, "maturity"]] as const) {
    check(!command || boundary && command.purpose === purpose && command.clockId === boundary.clockId
      && command.boundaryTimeSeconds === boundary.frozenTimeSeconds, "saved_settlement_changed");
  }
  check(!finalization || !maturity || finalization.renewalInvoiceId === maturity.renewalInvoiceId, "saved_invoice_changed");
}

function check(condition: unknown, code: string): asserts condition {
  if (!condition) {
    throw new Error("sandbox_renewal_resume:" + code);
  }
}
