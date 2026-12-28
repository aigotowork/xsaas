/** @aiPurpose Load optional email-verification feedback outside the root hydration dependencies. */
"use client";

import { lazy, Suspense } from "react";

const EmailVerificationDialog = lazy(() => import("./email-verification-dialog").then((module) => ({
  default: module.EmailVerificationDialog,
})));

/** @aiPurpose Render deferred session feedback. @aiUsage Mount once inside the root theme and internationalization providers. */
export function SessionFeedback() {
  return (
    <Suspense fallback={null}>
      <EmailVerificationDialog />
    </Suspense>
  );
}
