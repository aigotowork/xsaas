/** @aiPurpose Keep private Cloudflare inspection state and resource identities beside their adapters. */
import type { AdministratorDiagnosticCode } from "../admin-diagnostics.ts";
import type { SetupTarget } from "../contracts.ts";
import type { SetupFinding } from "../report.ts";
import type { Client } from "./client.ts";

/**
 * @aiPurpose Expose safe target and readiness details while keeping credentials in private in-memory state.
 * @aiUsage Render messages/manualActions; pass the original object to applyCloudflare in the same process.
 */
export interface CloudflareInspection {
  administratorCode?: AdministratorDiagnosticCode;
  findings: SetupFinding[];
  accountId?: string;
  zoneId?: string;
  messages: string[];
  manualActions: string[];
  checkActions: string[];
}

export interface SetupQueryResult { success: boolean; results: Record<string, unknown>[]; error?: string }

export interface Resource { [key: string]: unknown }

export interface Zone { id: string; name: string; account: { id: string } }

export interface Widget {
  sitekey: string; secret?: string; name: string; mode: string; domains: string[];
  bot_fight_mode?: boolean; clearance_level?: string; ephemeral_id?: boolean; offlabel?: boolean;
}

export interface EmailDomain { name: string; enabled: boolean }

export interface ResourceDefinition {
  administratorCode?: AdministratorDiagnosticCode;
  kind: "worker" | "d1" | "kv" | "r2" | "queue";
  role?: "primary" | "dlq";
  label: string; name: string; nameField: string; path: string; permission: string;
  existing?: Resource; inspected?: boolean;
  jurisdiction?: string;
}

export interface DomainRoute { pattern: string; custom_domain?: boolean; zone_id?: string; zone_name?: string }

export interface WranglerConfig extends Record<string, unknown> {
  vars?: Record<string, string>;
  d1_databases?: { binding: string; database_name?: string; database_id?: string }[];
  kv_namespaces?: { binding: string; id?: string }[];
  images?: { binding: string };
  routes?: (string | DomainRoute)[];
  send_email?: { name: string; allowed_sender_addresses?: string[] }[];
  r2_buckets?: { binding: string; bucket_name: string; jurisdiction?: string }[];
  queues?: { producers?: { binding: string; queue: string }[]; consumers?: { queue: string; dead_letter_queue?: string }[] };
}

export interface Snapshot {
  client: Client; config: WranglerConfig; target: SetupTarget; zone: Zone; resources: ResourceDefinition[];
  queues?: Resource[];
  widget?: Widget; turnstileInspected?: boolean; email?: EmailDomain; emailInspected?: boolean;
}
