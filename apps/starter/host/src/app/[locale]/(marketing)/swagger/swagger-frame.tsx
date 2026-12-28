/** @aiPurpose Own the standalone browser's optional Swagger iframe and resource failure feedback. */
"use client";

import { useEffect, useRef, useState } from "react";
import { useTheme } from "next-themes";

import { Alert, AlertDescription, AlertTitle } from "@xsaas/ui/components/feedback/alert.tsx";
import { Button } from "@xsaas/ui/components/actions/button.tsx";
import { Spinner } from "@xsaas/ui/components/feedback/spinner.tsx";

const FRAME_LOAD_TIMEOUT_MS = 30_000;
const FRAME_PATH = "/swagger-ui/index.html";

/** @aiUsage Supply translated labels; opening loads assets, closing unloads in-memory authorization. */
export function SwaggerFrame({ labels }: SwaggerFrameProps) {
  const [phase, setPhase] = useState<FramePhase>("idle");
  const frame = useRef<HTMLIFrameElement>(null);
  const { resolvedTheme } = useTheme();

  useEffect(() => {
    if (phase !== "loading") {
      return;
    }

    function receiveStatus(event: MessageEvent<unknown>) {
      if (event.origin !== window.location.origin || event.source !== frame.current?.contentWindow) {
        return;
      }
      const message = event.data;
      if (typeof message !== "object" || message === null || !("type" in message)) {
        return;
      }
      if (message.type === "swagger-ui:ready") {
        setPhase("ready");
      } else if (message.type === "swagger-ui:failed") {
        setPhase("failed");
      }
    }

    const timeout = window.setTimeout(() => setPhase("failed"), FRAME_LOAD_TIMEOUT_MS);
    window.addEventListener("message", receiveStatus);
    return () => {
      window.clearTimeout(timeout);
      window.removeEventListener("message", receiveStatus);
    };
  }, [phase]);

  return (
    <div aria-busy={phase === "loading"} className="flex min-w-0 flex-col gap-4 rounded-lg border p-3 sm:p-4">
      <div className="flex flex-wrap items-center gap-3">
        {phase === "idle" || phase === "failed" ? (
          <Button type="button" onClick={() => setPhase("loading")}>
            {phase === "failed" ? labels.retry : labels.open}
          </Button>
        ) : (
          <Button type="button" variant="outline" onClick={() => setPhase("idle")}>
            {labels.close}
          </Button>
        )}
        <FrameStatus phase={phase} labels={labels} />
      </div>

      {phase === "failed" ? (
        <Alert>
          <AlertTitle>{labels.failed}</AlertTitle>
          <AlertDescription>{labels.failureBody}</AlertDescription>
        </Alert>
      ) : null}

      {phase === "loading" || phase === "ready" ? (
        /* oxlint-disable react/iframe-missing-sandbox -- Pinned local UI needs scripts and same-origin API access; this is document isolation. See docs/api/reference-ui.md#trusted-iframe-exception. */
        <iframe
          ref={frame}
          src={FRAME_PATH}
          title={labels.title}
          sandbox="allow-scripts allow-same-origin"
          referrerPolicy="no-referrer"
          className="h-[75vh] min-h-144 w-full rounded-md border bg-background"
          style={{ colorScheme: resolvedTheme === "dark" ? "dark" : "light" }}
          onError={() => setPhase("failed")}
        />
        /* oxlint-enable react/iframe-missing-sandbox */
      ) : null}
    </div>
  );
}

function FrameStatus({ phase, labels }: { phase: FramePhase; labels: SwaggerFrameProps["labels"] }) {
  const text = phase === "failed" ? null : labels[phase];
  return <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
    {phase === "loading" ? <Spinner size="small" className="motion-reduce:animate-none" /> : null}
    {text}
  </p>;
}

interface SwaggerFrameProps {
  labels: {
    open: string;
    close: string;
    idle: string;
    loading: string;
    ready: string;
    failed: string;
    failureBody: string;
    retry: string;
    title: string;
  };
}

type FramePhase = "idle" | "loading" | "ready" | "failed";
