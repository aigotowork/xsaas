/** @aiPurpose Inspect and prepare project Turnstile and email services with optional Images diagnostics. */
import type { SetupChanges, SetupProviderInput } from "../contracts.ts";
import { setupFinding } from "../report.ts";
import { blockerFinding, describeBlocker, listResources } from "./client.ts";
import type { CloudflareInspection, EmailDomain, Snapshot, Widget } from "./model.ts";

/** @aiPurpose Inspect the unique project widget and retain its exact state.
 * @aiUsage Use the entrypoint snapshot; failures add safe manual prerequisites.
 */
export async function inspectTurnstile({ snapshot, inspection, input }: { snapshot: Snapshot; inspection: CloudflareInspection; input: SetupProviderInput }): Promise<void> {
  try {
    const path = `/accounts/${snapshot.zone.account.id}/challenges/widgets`;
    const widgets = await listResources<Widget>({ client: snapshot.client, path });
    const named = widgets.filter((widget) => widget.name === input.target.projectName);
    const configured = named.find((widget) => widget.sitekey === input.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY);
    if (!configured && named.length > 1) {
      throw new Error("ambiguous-widget");
    }
    snapshot.widget = configured ?? named[0];
    if (snapshot.widget) {
      snapshot.widget = (await snapshot.client<Widget>({ path: `${path}/${encodeURIComponent(snapshot.widget.sitekey)}` })).result;
    }
    snapshot.turnstileInspected = true;
    inspection.messages.push(`Turnstile: ${snapshot.widget ? "reuse project widget" : "missing project widget"}.`);
  } catch (error) {
    inspection.manualActions.push(describeBlocker({ product: "Turnstile (select a unique widget named after the project)", error, permission: "Turnstile Sites Read/Edit" }));
    inspection.findings.push(blockerFinding({ product: "Turnstile (select a unique widget named after the project)", error, permission: "Turnstile Sites Read/Edit" }));
  }
}

/** @aiPurpose Inspect the project notification sending domain.
 * @aiUsage Use the selected zone; retain inspected state separately from domain presence.
 */
export async function inspectEmail({ snapshot, inspection }: { snapshot: Snapshot; inspection: CloudflareInspection }): Promise<void> {
  try {
    const domains = await listResources<EmailDomain>({ client: snapshot.client, path: `/zones/${snapshot.zone.id}/email/sending/subdomains` });
    snapshot.email = domains.find((domain) => domain.name === `notifications.${snapshot.target.hostname}`);
    snapshot.emailInspected = true;
    inspection.messages.push(`Email Sending: ${snapshot.email?.enabled ? "enabled" : snapshot.email ? "disabled" : "missing"} notifications.${snapshot.target.hostname}.`);
  } catch (error) {
    inspection.manualActions.push(describeBlocker({ product: "Email Sending", error, permission: "Email Sending Read/Edit on the production zone" }));
    inspection.findings.push(blockerFinding({ product: "Email Sending", error, permission: "Email Sending Read/Edit on the production zone" }));
  }
}

/** @aiPurpose Record optional Images API readiness without enabling a paid plan.
 * @aiUsage Call after core inspection; failure remains an informational notice.
 */
export async function inspectImages({ snapshot, inspection }: { snapshot: Snapshot; inspection: CloudflareInspection }): Promise<void> {
  // Images API access is independent of the Workers Images binding and never authorizes billing.
  try {
    await snapshot.client({ path: `/accounts/${snapshot.zone.account.id}/images/v1/stats` });
    inspection.messages.push("Images API: verified; existing Images binding is retained.");
  } catch (error) {
    inspection.findings.push(setupFinding({ code: "images.optional" }));
    inspection.messages.push(`${describeBlocker({ product: "Images API (optional verification; existing binding retained)", error, permission: "Cloudflare Images Read/Edit" })} This notice does not block setup. The Images product API is separate from R2/S3 file storage; S3 keys will not fix it. If you need the Images API, check product enablement and permissions in the dashboard; setup never activates a paid plan.`);
  }
}

/** @aiPurpose Preview widget and local key changes using the shared update predicate.
 * @aiUsage Use the same snapshot and setup input later supplied to apply.
 */
export function getTurnstileCheckActions({ snapshot, input }: { snapshot: Snapshot; input: SetupProviderInput }): string[] {
  if (!snapshot.turnstileInspected) {
    return [];
  }
  const widget = snapshot.widget;
  if (!widget) {
    return ["Create the named project Turnstile widget in managed mode for the production hostname."];
  }
  const actions: string[] = [];
  if (widgetNeedsUpdate({ widget, hostname: input.target.hostname })) {
    actions.push("Update the project Turnstile widget to managed mode and allow the production hostname.");
  }
  if (input.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY !== widget.sitekey || !input.env.TURNSTILE_SECRET_KEY) {
    actions.push("Store the matching NEXT_PUBLIC_TURNSTILE_SITE_KEY and TURNSTILE_SECRET_KEY securely in the project environment.");
  }
  return actions;
}

/** @aiPurpose Prepare the inspected project widget and return its local key changes.
 * @aiUsage Call in the entrypoint apply order; local files are saved by the command.
 */
export async function applyTurnstile({ snapshot, input, changes }: { snapshot: Snapshot; input: SetupProviderInput; changes: SetupChanges }): Promise<void> {
  if (!snapshot.turnstileInspected) {
    return;
  }
  try {
    snapshot.widget = await configureWidget({ snapshot, changes });
    saveTurnstileKeys({ widget: snapshot.widget, input, changes });
  } catch (error) {
    snapshot.turnstileInspected = false;
    changes.manualActions.push(describeBlocker({ product: "Turnstile", error, permission: "Turnstile Sites Edit" }));
    changes.findings?.push(blockerFinding({ product: "Turnstile", error, permission: "Turnstile Sites Edit" }));
  }
}

async function configureWidget({ snapshot, changes }: { snapshot: Snapshot; changes: SetupChanges }): Promise<Widget> {
  const path = `/accounts/${snapshot.zone.account.id}/challenges/widgets`;
  const existing = snapshot.widget;
  if (!existing) {
    const created = await snapshot.client<Widget>({ path, method: "POST", body: { name: snapshot.target.projectName, mode: "managed", domains: [snapshot.target.hostname] } });
    changes.messages.push("Created the project Turnstile widget.");
    return created.result;
  }
  if (!widgetNeedsUpdate({ widget: existing, hostname: snapshot.target.hostname })) {
    return existing;
  }
  const { name, domains, bot_fight_mode, clearance_level, ephemeral_id, offlabel } = existing;
  const updated = await snapshot.client<Widget>({ path: `${path}/${encodeURIComponent(existing.sitekey)}`, method: "PUT", body: { name, domains: [...new Set([...domains, snapshot.target.hostname])], mode: "managed", bot_fight_mode, clearance_level, ephemeral_id, offlabel } });
  changes.messages.push("Updated the project Turnstile widget's allowed hostname and managed mode.");
  return { ...existing, ...updated.result };
}

function widgetNeedsUpdate({ widget, hostname }: { widget: Widget; hostname: string }): boolean {
  return widget.mode !== "managed" || !widget.domains.includes(hostname);
}

function saveTurnstileKeys({ widget, input, changes }: { widget: Widget; input: SetupProviderInput; changes: SetupChanges }): void {
  if (!widget?.sitekey) {
    throw new Error("missing-widget-key");
  }
  changes.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY = widget.sitekey;
  const secret = widget.secret || (input.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY === widget.sitekey ? input.env.TURNSTILE_SECRET_KEY : undefined);
  if (secret) {
    changes.env.TURNSTILE_SECRET_KEY = secret;
  } else {
    changes.findings?.push(setupFinding({ code: "turnstile.secret", kind: "manual" }));
    changes.manualActions.push("Retrieve the existing project's Turnstile secret from https://dash.cloudflare.com/?to=/:account/turnstile and set TURNSTILE_SECRET_KEY securely. Setup never rotates widget secrets.");
  }
}

/** @aiPurpose Prepare the inspected sending domain and retain partial outcomes.
 * @aiUsage Call after Turnstile; blocked or disabled domains remain manual actions.
 */
export async function applyEmail({ snapshot, changes }: { snapshot: Snapshot; changes: SetupChanges }): Promise<void> {
  if (!snapshot.emailInspected) {
    return;
  }
  const name = `notifications.${snapshot.target.hostname}`;
  if (snapshot.email && !snapshot.email.enabled) {
    changes.findings?.push(setupFinding({ code: "email.disabled", kind: "manual", args: { hostname: snapshot.target.hostname } }));
    changes.manualActions.push(`Email Sending ${name} exists but is disabled. Enable it in https://dash.cloudflare.com/?to=/:account/email-service/sending and verify its authentication DNS; setup will not delete or recreate it.`);
    return;
  }
  if (snapshot.email) {
    return;
  }
  try {
    snapshot.email = (await snapshot.client<EmailDomain>({ path: `/zones/${snapshot.zone.id}/email/sending/subdomains`, method: "POST", body: { name } })).result;
    changes.messages.push(`Created Email Sending ${name}; Cloudflare creates its authentication DNS. Allow DNS propagation before sending.`);
    if (!snapshot.email.enabled) {
      changes.findings?.push(setupFinding({ code: "email.disabled", kind: "manual", args: { hostname: snapshot.target.hostname } }));
      changes.manualActions.push(`Email Sending ${name} was created but is not enabled. Review its status and authentication DNS at https://dash.cloudflare.com/?to=/:account/email-service/sending.`);
    }
  } catch (error) {
    snapshot.emailInspected = false;
    changes.manualActions.push(describeBlocker({ product: `Email Sending ${name}`, error, permission: "Email Sending Edit on the production zone; enable Email Service in the dashboard if required" }));
    changes.findings?.push(blockerFinding({ product: `Email Sending ${name}`, error, permission: "Email Sending Edit on the production zone; enable Email Service in the dashboard if required" }));
  }
}
