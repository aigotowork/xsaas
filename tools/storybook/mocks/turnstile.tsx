/** @aiPurpose Model explicit challenge outcomes without loading Cloudflare's script or accepting a challenge automatically. */
import { forwardRef, useImperativeHandle, useState } from "react";
import type { TurnstileInstance, TurnstileProps } from "@marsidev/react-turnstile";

const previewToken = "storybook-challenge-token";

/** @aiPurpose Offer controllable challenge callbacks and the native imperative handle. @aiUsage Operate the completion, expiry or failure buttons in a real authentication scene. */
export const Turnstile = forwardRef<TurnstileInstance | undefined, TurnstileProps>(function TurnstilePreview({ onSuccess, onExpire, onError }, ref) {
  const [token, setToken] = useState<string>();
  useImperativeHandle(ref, () => ({
    render: () => "storybook-challenge",
    execute: () => undefined,
    reset: () => setToken(undefined),
    remove: () => setToken(undefined),
    getResponse: () => token,
    getResponsePromise: async () => {
      if (!token) {
        throw new Error("Complete the preview challenge first");
      }
      return token;
    },
    isExpired: () => token === undefined,
  }), [token]);
  return (
    <div role="group" aria-label="Preview challenge">
      <button type="button" onClick={() => { setToken(previewToken); onSuccess?.(previewToken); }}>Complete challenge</button>
      <button type="button" onClick={() => { setToken(undefined); onExpire?.(previewToken); }}>Expire challenge</button>
      <button type="button" onClick={() => { setToken(undefined); onError?.("600000"); }}>Fail challenge</button>
    </div>
  );
});
