/** @aiPurpose Present fixed preparation commands, live output, cancellation and a return to setup inspection. */
import { useEffect, useRef, useState } from "react";
import { Alert, Button, Select, Space, Tag, Typography } from "antd";
import { CircleStop, ExternalLink, Play, RefreshCw, Terminal } from "lucide-react";

import { PREPARATION_COMMANDS, type PreparationActionId, type PreparationJob } from "../../preparation-contracts.ts";
import { wizardRequest } from "../state.ts";
import en from "../messages/preparation/en.json";
import es from "../messages/preparation/es.json";
import zh from "../messages/preparation/zh.json";
import "./preparation-actions.scss";

const COPIES = { en, es, zh };
const POLL_INTERVAL_MS = 800;
const ACTION_IDS = Object.keys(PREPARATION_COMMANDS) as PreparationActionId[];

interface PreparationActionsProps {
  locale: keyof typeof COPIES;
  disabled?: boolean;
  initialAction?: PreparationActionId;
  onComplete?: (job: PreparationJob) => void;
  onRecheck?: () => void;
  onBusyChange?: (busy: boolean) => void;
}

/** @aiPurpose Display bounded local preparation as drawer content without owning navigation.
 * @aiUsage Keep mounted when hiding the drawer so polling and onBusyChange continue; initialAction only selects, never starts.
 * @aiBehavior Only the run button starts authorization; completion offers explicit status and setup rechecks.
 */
export function PreparationActions({ locale, disabled, initialAction, onComplete, onRecheck, onBusyChange }: PreparationActionsProps) {
  const copy = COPIES[locale];
  const [action, setAction] = useState<PreparationActionId>(initialAction ?? "node-version");
  const { job, error, loading, requesting, start, cancel, reconnect } = usePreparationJob();
  const completed = useRef<string | undefined>(undefined);
  const running = job?.state === "running";
  const busy = requesting || running;

  useEffect(() => {
    if (initialAction) {
      setAction(initialAction);
    }
  }, [initialAction]);
  useEffect(() => {
    onBusyChange?.(busy);
  }, [busy, onBusyChange]);
  useEffect(() => {
    if (job && job.state !== "running" && completed.current !== job.id) {
      completed.current = job.id;
      onComplete?.(job);
    }
  }, [job, onComplete]);

  return (
    <section className="preparation-actions" aria-label={copy.title}>
      <Typography.Paragraph type="secondary">{copy.intro}</Typography.Paragraph>
      <PreparationCommand action={action} busy={busy} onChange={setAction} copy={copy} />
      <PreparationControls
        action={action} copy={copy} busy={busy} running={running}
        disabled={disabled || loading || Boolean(error)} requesting={requesting}
        onStart={() => { void start(action); }} onCancel={() => { void cancel(); }}
      />
      {error && <Alert type="error" showIcon message={copy.errors[error]} action={<Button size="small" onClick={() => void reconnect()}>{copy.reconnect}</Button>} />}
      {job && <PreparationOutput job={job} copy={copy} />}
      {job && !running && <PreparationCompletion job={job} disabled={disabled || requesting} start={start} onRecheck={onRecheck} copy={copy} />}
    </section>
  );
}

function PreparationControls({ action, copy, busy, running, disabled, requesting, onStart, onCancel }: {
  action: PreparationActionId;
  copy: typeof en;
  busy: boolean;
  running: boolean;
  disabled?: boolean;
  requesting: boolean;
  onStart: () => void;
  onCancel: () => void;
}) {
  const authorization = action.endsWith("-login");
  return <>
    {authorization && <Alert type="info" showIcon message={copy.authorization} />}
    <Space wrap>
      <Button type="primary" icon={<Play />} loading={busy} disabled={disabled} onClick={onStart}>
        {authorization ? copy.authorize : copy.run}
      </Button>
      {running && <Button icon={<CircleStop />} disabled={requesting} onClick={onCancel}>{copy.cancel}</Button>}
    </Space>
  </>;
}

function PreparationCommand({ action, busy, onChange, copy }: { action: PreparationActionId; busy: boolean; onChange: (action: PreparationActionId) => void; copy: typeof en }) {
  const command = PREPARATION_COMMANDS[action];
  return <>
    <label className="preparation-action-label" htmlFor="preparation-command">{copy.command}</label>
    <Select
      id="preparation-command"
      value={action}
      disabled={busy}
      onChange={onChange}
      options={ACTION_IDS.map((id) => ({ value: id, label: copy.actions[id] }))}
    />
    {action === "google-connectivity" ? <Typography.Paragraph>{copy.googleDiagnostic}</Typography.Paragraph> : (
      <pre className="preparation-command"><code>{[command.command, ...command.args].join(" ")}</code></pre>
    )}
  </>;
}

function PreparationCompletion({ job, disabled, start, onRecheck, copy }: { job: PreparationJob; disabled?: boolean; start: (action: PreparationActionId) => Promise<void>; onRecheck?: () => void; copy: typeof en }) {
  return (
    <Space wrap>
      {job.action.endsWith("-login") && (
        <Button icon={<RefreshCw />} disabled={disabled} onClick={() => void start(job.action === "github-login" ? "github-status" : "wrangler-status")}>
          {copy.checkAuthorization}
        </Button>
      )}
      {onRecheck && <Button icon={<RefreshCw />} disabled={disabled} onClick={onRecheck}>{copy.recheck}</Button>}
    </Space>
  );
}

function PreparationOutput({ job, copy }: { job: PreparationJob; copy: typeof en }) {
  const statusColor = job.state === "failed" ? "error" : job.state === "succeeded" ? "success" : "processing";
  const authorizationLinks = job.action.endsWith("-login") ? [...new Set(job.output.match(/https:\/\/[^\s<>"'`]+/g) ?? [])].filter((link) => {
    try {
      const url = new URL(link);
      return !url.username && !url.password && !url.port && (
        (url.hostname === "github.com" && url.pathname.startsWith("/login/")) || url.hostname === "dash.cloudflare.com"
      );
    } catch {
      return false;
    }
  }) : [];
  return (
    <section className="preparation-result" aria-label={copy.output}>
      <Space wrap>
        <Terminal />
        <Typography.Text strong>{copy.actions[job.action]}</Typography.Text>
        <Tag color={statusColor}>{copy.states[job.state]}</Tag>
        {job.code !== undefined && <Typography.Text type="secondary">{copy.exitCode}: {job.code}</Typography.Text>}
      </Space>
      {job.reason && <Alert type="warning" showIcon message={copy.reasons[job.reason]} />}
      <pre className="preparation-output" role="log" aria-live="off" tabIndex={0} aria-label={copy.output}>{job.output || copy.waiting}</pre>
      {authorizationLinks.map((url) => (
        <Space wrap key={url}>
          <Button href={url} target="_blank" rel="noreferrer" icon={<ExternalLink />}>{copy.openAuthorization}</Button>
          <Typography.Text copyable={{ text: url, tooltips: [copy.copyAuthorization, false] }}>{new URL(url).hostname}</Typography.Text>
        </Space>
      ))}
      <Typography.Text type="secondary" role="status">{runningDescription({ job, copy })}</Typography.Text>
    </section>
  );
}

function runningDescription({ job, copy }: { job: PreparationJob; copy: typeof en }): string {
  if (job.state === "running") {
    return copy.live;
  }
  return job.state === "cancelled" ? copy.cancelled : copy.after;
}

function usePreparationJob() {
  const [job, setJob] = useState<PreparationJob>();
  const [error, setError] = useState<keyof typeof en.errors>();
  const [loading, setLoading] = useState(true);
  const [requesting, setRequesting] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    void wizardRequest<{ job?: PreparationJob }>({ path: "/api/preparation", signal: controller.signal })
      .then((result) => setJob(result.job))
      .catch(() => {
        if (!controller.signal.aborted) {
          setError("connection");
        }
      }).finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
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
      void wizardRequest<{ job?: PreparationJob }>({ path: "/api/preparation", signal: controller.signal })
        .then((result) => {
          setJob(result.job);
          setError(undefined);
        }).catch(() => {
          if (!controller.signal.aborted) {
            setError("connection");
          }
        }).finally(() => {
          pending = false;
        });
    }, POLL_INTERVAL_MS);
    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, [job?.id, job?.state]);

  async function submit({ path, body }: { path: string; body: object }) {
    if (requesting) {
      return;
    }
    setRequesting(true);
    setError(undefined);
    try {
      const result = await wizardRequest<{ job: PreparationJob }>({ path, body });
      setJob(result.job);
    } catch (cause) {
      setError(cause instanceof Error && ["job-running", "preparation-running"].includes(cause.message) ? "busy" : "connection");
    } finally {
      setRequesting(false);
    }
  }
  return {
    job, error, loading, requesting,
    start: (action: PreparationActionId) => submit({ path: "/api/preparation", body: { action } }),
    cancel: () => submit({ path: "/api/preparation/cancel", body: { jobId: job?.id } }),
    reconnect: async () => {
      try {
        const result = await wizardRequest<{ job?: PreparationJob }>({ path: "/api/preparation" });
        setJob(result.job);
        setError(undefined);
      } catch {
        setError("connection");
      }
    },
  };
}
