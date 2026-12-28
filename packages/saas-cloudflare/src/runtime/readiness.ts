/** @aiPurpose Probe Worker D1 and KV bindings with bounded timeouts for readiness checks. */
import "server-only";

const DEFAULT_READINESS_TIMEOUT_MS = 2_000;
const D1_READINESS_PROBE_SQL = "SELECT 1";
const KV_READINESS_PROBE_KEY = "__readiness_probe__";

export const READINESS_CHECK_STATUS = {
  OK: "ok",
  FAILED: "failed",
  UNCONFIGURED: "unconfigured",
} as const;

export type ReadinessCheckStatus =
  (typeof READINESS_CHECK_STATUS)[keyof typeof READINESS_CHECK_STATUS];

export interface WorkerReadinessChecks {
  d1: ReadinessCheckStatus;
  kv: ReadinessCheckStatus;
}

export interface WorkerReadinessResult {
  ok: boolean;
  checks: WorkerReadinessChecks;
}

export interface ReadinessD1Binding {
  prepare: (query: string) => { first: () => Promise<unknown> };
}

export interface ReadinessKvBinding {
  get: (key: string) => Promise<unknown>;
}

export interface ReadinessEnv {
  D1_DB?: ReadinessD1Binding;
  KV_STORE?: ReadinessKvBinding;
}

async function runBoundedProbe({
  probe,
  timeoutMs,
}: {
  probe: () => Promise<unknown>;
  timeoutMs: number;
}): Promise<ReadinessCheckStatus> {
  let timer: ReturnType<typeof setTimeout> | undefined;

  const probePromise = probe();
  // Prevent an unhandled rejection if the timeout wins before the underlying binding settles.
  void probePromise.catch(() => undefined);

  try {
    await Promise.race([
      probePromise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(new Error("readiness_probe_timeout"));
        }, timeoutMs);
      }),
    ]);

    return READINESS_CHECK_STATUS.OK;
  } catch {
    return READINESS_CHECK_STATUS.FAILED;
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
}

/**
 * @aiPurpose Check D1 and KV readiness without exposing raw binding errors.
 * @aiUsage Call from `/_worker/ready`; D1 must succeed and KV must not fail.
 */
export async function checkWorkerReadiness({
  env,
  timeoutMs = DEFAULT_READINESS_TIMEOUT_MS,
}: {
  env: ReadinessEnv;
  timeoutMs?: number;
}): Promise<WorkerReadinessResult> {
  const d1Binding = env.D1_DB;
  const kvBinding = env.KV_STORE;

  const [d1, kv] = await Promise.all([
    d1Binding
      ? runBoundedProbe({
          probe: () => d1Binding.prepare(D1_READINESS_PROBE_SQL).first(),
          timeoutMs,
        })
      : Promise.resolve(READINESS_CHECK_STATUS.UNCONFIGURED),
    kvBinding
      ? runBoundedProbe({
          probe: () => kvBinding.get(KV_READINESS_PROBE_KEY),
          timeoutMs,
        })
      : Promise.resolve(READINESS_CHECK_STATUS.UNCONFIGURED),
  ]);

  const ok = d1 === READINESS_CHECK_STATUS.OK && kv !== READINESS_CHECK_STATUS.FAILED;

  return {
    ok,
    checks: { d1, kv },
  };
}

/**
 * @aiPurpose Build the HTTP response for `/_worker/ready` with `no-store` caching.
 * @aiUsage Supports `GET` and `HEAD`; `HEAD` omits the response body.
 */
export async function readinessResponse({
  env,
  method = "GET",
  timeoutMs,
}: {
  env: ReadinessEnv;
  method?: string;
  timeoutMs?: number;
}): Promise<Response> {
  const result = await checkWorkerReadiness({ env, timeoutMs });

  return new Response(method === "HEAD" ? null : JSON.stringify(result), {
    status: result.ok ? 200 : 503,
    headers: {
      "cache-control": "no-store",
      "content-type": "application/json",
    },
  });
}
