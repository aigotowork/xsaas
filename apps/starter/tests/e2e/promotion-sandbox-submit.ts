/** @aiPurpose Observe one original native Checkout submission through transport and browser outcome. */
import type { Locator, Page, Request } from "playwright";
import type { CatalogCheckoutCommand } from "@xsaas/saas-client/features/dashboard/billing/history/checkout-draft.ts";
import { clickHydratedLocator } from "./app-frame";
import { DEFAULT_MESSAGES } from "./auth-helpers";
import { DEFAULT_LOCALE } from "../../config/i18n/config";
import { getTranslator } from "@xsaas/i18n/translator.ts";
import { isSandboxCheckoutRequest, matchesSandboxCheckoutNavigation, observeSandboxCheckoutResponse, readSandboxCheckoutCommand,
  readSandboxCheckoutResult, sandboxCheckoutRemaining, sandboxCheckoutRpcUrl, withinSandboxCheckoutDeadline } from "./promotion-sandbox-rpc.ts";

/** @aiPurpose Keep acceptance tied to the submitted command rather than an unrelated page POST. @aiUsage Pass the original total deadline; this performs one native click and never retries a submission. */
export async function submitSandboxCheckout({ page, button, workspaceId, productRef, deadline, expected, originalRequestKey }: {
  page: Page; button: Locator; workspaceId: string; productRef: { id: string; revision: number };
  deadline: number; expected: "checkout" | "unconfirmed" | "paid"; originalRequestKey?: string;
}): Promise<CatalogCheckoutCommand> {
  const pageUrl = new URL(page.url());
  const rpcUrl = sandboxCheckoutRpcUrl(pageUrl.origin);
  const billingT = await getTranslator({ locale: DEFAULT_LOCALE, namespace: "Client.BillingPlatform" });
  const formIndex = await button.evaluate((element) => {
    const form = element.closest("form");
    return form ? Array.from(document.forms).indexOf(form) : -1;
  });
  if (formIndex < 0) {
    throw new Error("sandbox_checkout_original_form_missing");
  }
  const feedback = page.locator("form").nth(formIndex).getByRole("status");
  const diagnostic = { stage: "submit", submissions: 0, status: null as number | null,
    bodyConsumed: false, bodyReads: 0, networkTerminal: "not-completed", networkFailed: false, result: "unknown", outcome: "unknown" };
  function isCheckout(request: Request) {
    return isSandboxCheckoutRequest({ request, page, url: rpcUrl });
  }
  let observeNavigation: ((url: string) => void) | undefined;
  const navigation = new Promise<string>((resolve) => {
    observeNavigation = resolve;
  });
  function countSubmission(request: Request) {
    if (isCheckout(request)) {
      diagnostic.submissions++;
    }
    if (request.isNavigationRequest() && request.frame() === page.mainFrame()) {
      observeNavigation?.(request.url());
    }
  }
  function recordNetworkFailure(request: Request) {
    if (isCheckout(request)) {
      diagnostic.networkFailed = true;
    }
  }
  const observer = await observeSandboxCheckoutResponse({ page, url: rpcUrl });
  page.on("request", countSubmission);
  page.on("requestfailed", recordNetworkFailure);
  try {
    const [request] = await withinSandboxCheckoutDeadline({ deadline, promise: Promise.all([
      page.waitForRequest(isCheckout, { timeout: sandboxCheckoutRemaining(deadline) }),
      clickHydratedLocator(button),
    ]) });
    diagnostic.stage = "command";
    if (request.headers()["content-type"]?.split(";")[0].trim() !== "application/json" || request.headers().authorization) {
      throw new Error("sandbox_checkout_unexpected_request");
    }
    const command = readSandboxCheckoutCommand({ body: request.postDataJSON(), workspaceId, productRef, originalRequestKey });
    diagnostic.stage = "response";
    const response = await withinSandboxCheckoutDeadline({ deadline, promise: request.response() });
    if (!response) {
      throw new Error("sandbox_checkout_network_response_missing");
    }
    diagnostic.status = response.status();
    diagnostic.stage = "transport";
    const evidence = await observer.complete({ request, deadline });
    diagnostic.bodyConsumed = true;
    diagnostic.networkTerminal = evidence.networkTerminal;
    if (evidence.status !== response.status() || evidence.contentType !== (response.headers()["content-type"] ?? "")) {
      throw new Error("sandbox_checkout_unexpected_response");
    }
    const result = readSandboxCheckoutResult(evidence);
    diagnostic.result = result.kind;
    if (expected === "paid" && (result.kind !== "success" || result.data.payment !== "paid")) {
      throw new Error("sandbox_checkout_native_outcome_mismatch");
    }
    if (expected === "checkout" && (result.kind !== "success" || result.data.payment !== "pending" || !result.data.url)) {
      throw new Error("sandbox_checkout_native_outcome_mismatch");
    }
    if (expected === "unconfirmed" && result.kind === "success" && result.data.payment !== "pending") {
      throw new Error("sandbox_checkout_native_outcome_mismatch");
    }
    diagnostic.stage = "native_outcome";
    const outcome = await withinSandboxCheckoutDeadline({ deadline, promise: Promise.race([
      navigation.then((actual) => {
        if (result.kind !== "success" || !result.data.url || !matchesSandboxCheckoutNavigation({ actual, expected: result.data.url })) {
          throw new Error("sandbox_checkout_native_navigation_mismatch");
        }
        return "checkout" as const;
      }),
      feedback.filter({ hasText: DEFAULT_MESSAGES.Client.Promotion.Customer.checkoutUnconfirmed })
        .waitFor({ state: "visible", timeout: sandboxCheckoutRemaining(deadline) }).then(() => "unconfirmed" as const),
      feedback.and(page.getByText(billingT("status", { status: "paid" }), { exact: true }))
        .waitFor({ state: "visible", timeout: sandboxCheckoutRemaining(deadline) }).then(() => "paid" as const),
    ]) });
    diagnostic.outcome = outcome;
    if (diagnostic.submissions !== 1 || observer.bodyReads !== 1 || outcome !== expected) {
      throw new Error("sandbox_checkout_native_outcome_mismatch");
    }
    diagnostic.stage = "observed";
    return command;
  } catch (error) {
    const reason = diagnostic.networkFailed ? "sandbox_checkout_network_outcome_unknown"
      : error instanceof Error && error.message.startsWith("sandbox_checkout_") ? error.message : "sandbox_checkout_observation_failed";
    // oxlint-disable-next-line preserve-caught-error -- Transport errors can contain raw user payloads; retain only bounded diagnostics.
    throw new Error(`${reason}:${JSON.stringify(diagnostic)}`);
  } finally {
    page.off("request", countSubmission);
    page.off("requestfailed", recordNetworkFailure);
    diagnostic.bodyReads = observer.bodyReads;
    await observer.dispose();
    console.info("promotion_sandbox_checkout_submission", JSON.stringify(diagnostic));
  }
}
