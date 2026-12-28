/** @aiPurpose Keep wizard operations recoverable across views while the local server owns execution. */
import { useEffect, useState } from "react";

import type { WizardContext, WizardJob, WizardTarget } from "../contracts.ts";
import en from "./messages/en.json";

const POLL_INTERVAL_MS = 800;
export type MessageKey = keyof typeof en;

/** @aiPurpose Coordinate safe context, inspection, apply and reconnect requests.
 * @aiUsage Keep mounted for the workspace lifetime; changing views never starts another operation.
 */
export function useSetupWizard() {
  const [context, setContext] = useState<WizardContext>();
  const [job, setJob] = useState<WizardJob>();
  const [error, setError] = useState<MessageKey>();
  const [requesting, setRequesting] = useState(false);

  async function refresh() {
    const next = await wizardRequest<WizardContext>({ path: "/api/context" });
    setContext(next);
    setJob(next.job);
    return next;
  }

  useEffect(() => {
    const controller = new AbortController();
    void wizardRequest<WizardContext>({
      path: "/api/context",
      signal: controller.signal,
    })
      .then((data) => {
        setContext(data);
        setJob(data.job);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setError("connection-lost");
        }
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (job?.state !== "running") {
      return;
    }
    const controller = new AbortController();
    let pending = false;
    const timer = setInterval(() => {
      if (pending) {
        return;
      }
      pending = true;
      void wizardRequest<{ job: WizardJob }>({
        path: "/api/job",
        signal: controller.signal,
      })
        .then(async (data) => {
          if (data.job.state !== "running") {
            const next = await wizardRequest<WizardContext>({
              path: "/api/context",
              signal: controller.signal,
            });
            setContext(next);
          }
          setError(undefined);
          setJob(data.job);
        })
        .catch(() => {
          if (!controller.signal.aborted) {
            setError("connection-lost");
          }
        })
        .finally(() => {
          pending = false;
        });
    }, POLL_INTERVAL_MS);
    return () => {
      clearInterval(timer);
      controller.abort();
    };
  }, [job?.id, job?.state]);

  async function start({
    action,
    target,
    adminPassword,
  }: {
    action: "check" | "apply";
    target: WizardTarget;
    adminPassword?: string;
  }) {
    if (requesting || job?.state === "running") {
      return false;
    }
    setRequesting(true);
    setError(undefined);
    try {
      const result = await wizardRequest<{ job: WizardJob }>({
        path: "/api/jobs",
        body: {
          action,
          target,
          ...(action === "apply" ? { planId: job?.id, adminPassword } : {}),
        },
      });
      setJob(result.job);
      return true;
    } catch (failure) {
      const code =
        failure instanceof Error ? failure.message : "request-failed";
      setError(
        Object.hasOwn(en, code) ? (code as MessageKey) : "request-failed",
      );
      return false;
    } finally {
      setRequesting(false);
    }
  }

  return { context, job, error, requesting, start, refresh };
}

/** @aiPurpose Send a request scoped to the loopback operator session.
 * @aiUsage Body values must follow the owning API contract; never log private inputs.
 */
export async function wizardRequest<T>({
  path,
  body,
  signal,
}: {
  path: string;
  body?: unknown;
  signal?: AbortSignal;
}): Promise<T> {
  const token =
    document.querySelector<HTMLMetaElement>('meta[name="setup-token"]')
      ?.content ?? "";
  const response = await fetch(path, {
    method: body ? "POST" : "GET",
    headers: {
      "x-setup-token": token,
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
    signal,
  });
  if (!response.ok) {
    const data = (await response.json()) as { error?: string };
    throw new Error(data.error ?? "request-failed");
  }
  return response.json() as Promise<T>;
}
