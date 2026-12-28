/** @aiPurpose Own the official Google tag and keep all automatic metadata inside the same safe page boundary. */
import type { AnalyticsEvent } from "@xsaas/saas-server/modules/analytics/index.ts";
import { isAnalyticsMeasurementId } from "@xsaas/app/config/analytics.ts";
import { getBrowserPageParameters, type BrowserVisit } from "@xsaas/saas-server/modules/analytics/browser/index.ts";

const DATA_LAYER = "analyticsDataLayer";
const CONTEXT_WAIT_MS = 1500;
let installation: TagInstallation | undefined;

/**
 * @aiPurpose Load one official tag only after the caller has checked configuration and explicit consent.
 * @aiUsage Pass fixed safe metadata before loading; stop immediately on withdrawal or identity/config change.
 */
export function createBrowserTag({ measurementId, initialVisit, onReady }: {
  measurementId: string;
  initialVisit: BrowserVisit;
  onReady: () => void;
}): BrowserTag {
  const transport = installation ??= installGoogleTag(measurementId);
  const { layer } = transport;
  Reflect.set(window, `ga-disable-${measurementId}`, false);
  let stopped = false;
  let cancelContext: (() => void) | undefined;

  const command: (...args: unknown[]) => void = function () {
    if (!stopped) {
      // oxlint-disable-next-line prefer-rest-params -- Official gtag commands require an Arguments object, not a rest array.
      layer.push(arguments);
    }
  };

  transport.onReady = onReady;

  // All defaults precede config: implicit first_visit/session_start must never see a raw URL/title.
  command("consent", "default", {
    analytics_storage: "granted", ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied",
  });
  command("set", getBrowserPageParameters(initialVisit));
  if (!transport.started) {
    command("js", new Date());
  }
  command("config", measurementId, {
    ...getBrowserPageParameters(initialVisit),
    send_page_view: false,
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
    cookie_domain: "none",
    cookie_path: "/",
  });
  if (!transport.started) {
    transport.started = true;
    document.head.appendChild(transport.script);
  }

  return {
    isReady: () => transport.ready && !stopped,
    pause: () => {
      Reflect.set(window, `ga-disable-${measurementId}`, true);
      cancelContext?.();
    },
    setPage: (visit) => {
      Reflect.set(window, `ga-disable-${measurementId}`, false);
      if (transport.ready) {
        command("set", getBrowserPageParameters(visit));
      }
    },
    send: ({ event, visit }) => {
      if (transport.ready) {
        command("set", getBrowserPageParameters(visit));
        command("event", event.name, { ...event.params, send_to: measurementId });
      }
    },
    readContext: (onContext) => {
      cancelContext?.();
      if (!transport.ready || stopped) {
        return;
      }
      let clientId: string | undefined;
      let sessionId: string | undefined;
      let sessionReturned = false;
      let finished = false;
      function finish() {
        if (finished || stopped) {
          return;
        }
        finished = true;
        clearTimeout(timeout);
        if (clientId) {
          onContext({ clientId, ...(sessionId ? { sessionId } : {}) });
        }
      }
      const timeout = setTimeout(finish, CONTEXT_WAIT_MS);
      cancelContext = () => {
        finished = true;
        clearTimeout(timeout);
      };
      command("get", measurementId, "client_id", (value: unknown) => {
        if (typeof value === "string" && /^[A-Za-z0-9._-]{1,128}$/.test(value)) {
          clientId = value;
        }
        if (sessionReturned) {
          finish();
        }
      });
      command("get", measurementId, "session_id", (value: unknown) => {
        if ((typeof value === "string" || typeof value === "number") && /^[0-9]{1,20}$/.test(String(value))) {
          sessionId = String(value);
        }
        sessionReturned = true;
        if (clientId) {
          finish();
        }
      });
    },
    stop: () => {
      Reflect.set(window, `ga-disable-${measurementId}`, true);
      stopped = true;
      cancelContext?.();
      layer.length = 0;
      transport.onReady = undefined;
      transport.script.remove();
      if (!transport.ready) {
        transport.script.onload = null;
        transport.script.onerror = null;
        installation = undefined;
        Reflect.deleteProperty(window, DATA_LAYER);
      }
      clearBrowserTagCookies(measurementId);
    },
  };
}

/**
 * @aiPurpose Remove only cookies owned by this host-only, root-path tag installation.
 * @aiUsage Also call during denied/off startup to clean a prior document's cookies; never parse cookie values.
 */
export function clearBrowserTagCookies(measurementId: string | null | undefined) {
  const names = ["_ga"];
  if (isAnalyticsMeasurementId(measurementId)) {
    names.push(`_ga_${measurementId.slice(2)}`);
  }
  for (const name of names) {
    document.cookie = `${name}=; Max-Age=0; Path=/; SameSite=Lax${location.protocol === "https:" ? "; Secure" : ""}`;
  }
}

function installGoogleTag(measurementId: string): TagInstallation {
  const layer: IArguments[] = [];
  Reflect.set(window, DATA_LAYER, layer);
  const script = document.createElement("script");
  script.async = true;
  script.referrerPolicy = "no-referrer";
  script.src = `https://www.googletagmanager.com/gtag/js?id=${measurementId}&l=${DATA_LAYER}`;
  const transport: TagInstallation = { layer, script, ready: false, started: false };
  script.onload = () => {
    transport.ready = true;
    transport.onReady?.();
  };
  script.onerror = () => {
    layer.length = 0;
    transport.onReady = undefined;
  };
  return transport;
}

interface TagInstallation {
  layer: IArguments[];
  script: HTMLScriptElement;
  ready: boolean;
  started: boolean;
  onReady?: () => void;
}

interface BrowserTag {
  isReady: () => boolean;
  pause: () => void;
  setPage: (visit: BrowserVisit) => void;
  send: (input: { event: AnalyticsEvent; visit: BrowserVisit }) => void;
  readContext: (onContext: (context: { clientId: string; sessionId?: string }) => void) => void;
  stop: () => void;
}
