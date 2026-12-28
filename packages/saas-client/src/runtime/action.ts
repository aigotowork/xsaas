"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { InvocationPhase } from "@xsaas/saas-server/contracts/invocation-diagnostic.ts";

export interface ActionServerError {
  code: string;
  message: string;
  reason?: string;
  requestId?: string;
  phase?: InvocationPhase;
}

export interface HttpActionResult<Data, ValidationErrors = unknown> {
  data?: Data;
  serverError?: ActionServerError;
  validationErrors?: ValidationErrors;
}

export interface HttpActionCallbacks<Input, Data, ValidationErrors = unknown> {
  onExecute?(args: { input: Input }): unknown;
  onSuccess?(args: { data: Data; input: Input }): unknown;
  onError?(args: { error: Omit<HttpActionResult<Data, ValidationErrors>, "data">; input: Input }): unknown;
  onSettled?(args: { result: HttpActionResult<Data, ValidationErrors>; input: Input }): unknown;
  onNavigation?(args: { input: Input }): unknown;
}

/** Preserve Action-shaped feedback over HTTP without a Next runtime dependency. */
export function useAction<Input, Data, ValidationErrors = unknown>(
  action: (input: Input) => Promise<HttpActionResult<Data, ValidationErrors> | undefined>,
  callbacks: HttpActionCallbacks<Input, Data, ValidationErrors> = {},
) {
  const [result, setResult] = useState<HttpActionResult<Data, ValidationErrors>>({});
  const [input, setInput] = useState<Input>();
  const [status, setStatus] = useState<"idle" | "executing" | "hasSucceeded" | "hasErrored">("idle");
  const active = useRef(true);
  const invocation = useRef(0);
  const latest = useRef({ action, callbacks });
  latest.current = { action, callbacks };
  useEffect(() => {
    active.current = true;
    return () => { active.current = false; invocation.current += 1; };
  }, []);

  const executeAsync = useCallback(async (input?: Input) => {
    const currentInvocation = ++invocation.current;
    const { action: run, callbacks: lifecycle } = latest.current;
    const args = { input: input as Input };
    setInput(() => args.input);
    setStatus("executing");
    let nextResult: HttpActionResult<Data, ValidationErrors>;
    try {
      await lifecycle.onExecute?.(args);
      nextResult = await run(args.input) ?? { serverError: { code: "EMPTY_RESPONSE", message: "The operation returned no result." } };
    } catch (error) {
      nextResult = { serverError: { code: "NETWORK_ERROR", message: error instanceof Error ? error.message : "The request failed." } };
    }
    const failed = nextResult.serverError !== undefined || nextResult.validationErrors !== undefined;
    if (active.current && currentInvocation === invocation.current) {
      setResult(nextResult);
      setStatus(failed ? "hasErrored" : "hasSucceeded");
      if (failed) {
        await lifecycle.onError?.({ ...args, error: nextResult });
      } else {
        await lifecycle.onSuccess?.({ ...args, data: nextResult.data as Data });
      }
      await lifecycle.onSettled?.({ ...args, result: nextResult });
    }
    return nextResult;
  }, []);

  const execute = useCallback((input?: Input) => {
    void executeAsync(input).catch((error: unknown) => { console.error("Operation completion failed:", error); });
  }, [executeAsync]);
  const reset = useCallback(() => {
    invocation.current += 1;
    setResult({});
    setInput(undefined);
    setStatus("idle");
  }, []);
  return { execute, executeAsync, result, status, input, reset, isExecuting: status === "executing", isPending: status === "executing", isIdle: status === "idle", hasSucceeded: status === "hasSucceeded", hasErrored: status === "hasErrored" };
}
