/** @aiPurpose Format maintenance facts and localize only browser errors. */
import "server-only";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import type { getTranslator } from "@xsaas/i18n/translator.ts";
import { EDGE_HTML_CACHE_TTL_MINUTES, EDGE_HTML_CACHE_ZONE_PURGED_TTL_MINUTES } from "@xsaas/saas-server/runtime/policy/cache/cache-control.ts";
import { EDGE_HTML_ZONE_PURGE_OUTCOME } from "@xsaas/saas-server/runtime/policy/cache/edge-html-cache.ts";
import type { AdminSystemActionResult } from "./contracts";

type SystemFeedbackTranslator = Awaited<ReturnType<typeof getTranslator<"Client.Admin.SystemFeedback">>>;

type SystemActionErrorKey = `Client.Admin.SystemFeedback.Errors.${
  | "kvUnavailable"
  | "workersUnavailable"
  | "workersFailed"
  | "cloudflareUnconfigured"
  | "cloudflareFailed"
  | "noSearchableCollections"
  | "searchDisabled"}`;

interface SystemActionErrorPresentation {
  key: SystemActionErrorKey;
  details?: string;
}

interface SystemActionError extends ActionError {
  systemActionPresentation: SystemActionErrorPresentation;
}

/** @aiPurpose Format service facts in the panel locale. @aiUsage Counts, original machine message and partial status stay intact. */
export function formatAdminSystemActionFeedback({
  result,
  t,
}: {
  result: AdminSystemActionResult;
  t: SystemFeedbackTranslator;
}): string {
  const presentation = result.presentation;
  const message = presentation.key === "kvPurged" || presentation.key === "edgePurged"
    ? t(presentation.key, presentation.params)
    : presentation.key === "searchRebuiltCollection" || presentation.key === "searchClearedCollection"
      ? t(presentation.key, presentation.params)
      : presentation.key === "cloudflarePurgedWithId"
        ? t(presentation.key, presentation.params)
        : t(presentation.key);

  if (presentation.key === "edgePurged") {
    switch (presentation.zonePurge) {
      case EDGE_HTML_ZONE_PURGE_OUTCOME.OK:
        return t("edgeZoneOk", { message });
      case EDGE_HTML_ZONE_PURGE_OUTCOME.FAILED:
        return t("edgeZoneFailed", { message, minutes: EDGE_HTML_CACHE_ZONE_PURGED_TTL_MINUTES });
      case EDGE_HTML_ZONE_PURGE_OUTCOME.UNCONFIGURED:
        return t("edgeZoneUnconfigured", { message, minutes: EDGE_HTML_CACHE_TTL_MINUTES });
      case EDGE_HTML_ZONE_PURGE_OUTCOME.NONE:
        return message;
    }
  }

  if ("notes" in presentation && presentation.notes.length > 0) {
    return t("cmsPartial", {
      message,
      notes: presentation.notes.map((note) =>
        t(note, { minutes: EDGE_HTML_CACHE_ZONE_PURGED_TTL_MINUTES }),
      ).join(" "),
      retry: t("retry"),
    });
  }

  return message;
}

/** @aiPurpose Translate system refusals for browser actions. @aiUsage REST and MCP retain the original machine errors. */
export function localizeAdminSystemActionError({
  error,
  t,
}: {
  error: unknown;
  t: SystemFeedbackTranslator;
}): unknown {
  if (!isSystemActionError(error)) {
    return error;
  }

  const presentation = error.systemActionPresentation;
  if (presentation.key === "Client.Admin.SystemFeedback.Errors.workersFailed"
    || presentation.key === "Client.Admin.SystemFeedback.Errors.cloudflareFailed") {
    return new ActionError(error.code, {
      key: presentation.key,
      params: { details: presentation.details ?? t("Errors.unknownPurge") },
    });
  }

  return new ActionError(error.code, { key: presentation.key });
}

function isSystemActionError(error: unknown): error is SystemActionError {
  return error instanceof ActionError && "systemActionPresentation" in error;
}

export function systemActionError({
  code,
  message,
  presentation,
}: {
  code: string;
  message: string;
  presentation: SystemActionErrorPresentation;
}): SystemActionError {
  return Object.assign(new ActionError(code, message), { systemActionPresentation: presentation });
}

