---
schema: document
description: Better Auth Stripe webhook integration and retained workspace billing ownership.
---

# Better Auth and workspace billing

> [文档地图](../README.md) · [领域入口](README.md)

Integration state: the native adapter and explicit HTTP/auth wiring passed local signed-ingress unit tests and Workers/D1 scenarios in the isolated completion workspace. E2E, build, root integration and aggregate acceptance remain pending with mesive, as recorded in the [Task](../../packages/saas-server/src/modules/identity/auth/.controller/stripe-integration.md).

The application uses the pinned `@better-auth/stripe@1.7.15` plugin for its signed webhook ingress. This connects an actual plugin capability to the existing billing dispatcher. It does not enable the plugin's subscription management, per-user Customers, or organization management.

The goal is one maintained native signature boundary with one application billing execution path. Identity creation must not create a paying Customer, and a webhook must not create a second source of purchases or entitlements. The [billing server contracts](../../packages/saas-server/src/modules/billing/README.md) and [billing administration design](administration.md) remain authoritative for billing behavior.

| Fact or operation | Owner |
| --- | --- |
| Credentials, incoming provider accounts, browser sessions | Better Auth identity service |
| Membership and permission to manage a workspace's billing | Existing live workspace authorization |
| Billable reference | Workspace (`team`), including a personal workspace |
| Local Stripe Customer association | `team.stripeCustomerId`; `ensureStripeCustomer` provisions it |
| Checkout ownership | Internal purchase ID and retained Checkout admission/link proof |
| Signed delivery | Native Better Auth Stripe webhook endpoint |
| Payment intake, subscription reconciliation, refunds/disputes, fulfillment, credits, ledger, recovery | Existing application billing services |

`metadata.teamId` describes a Customer's workspace association. Native Checkout's `client_reference_id` identifies the purchase, not the identity or the workspace. No `UCID` field or independent identity-to-Customer mapping is introduced. User membership authorizes access to workspace billing; it does not turn the user into its payer.

## Native plugin boundary

[The adapter](../../packages/saas-server/src/modules/identity/auth/stripe/webhook.ts) invokes the published plugin with `createCustomerOnSignUp:false` and `subscription.enabled:false`, and registers only the returned native endpoint. The package otherwise adds `user.stripeCustomerId` and user Customer synchronization hooks even when subscription management is disabled. The adapter omits those unused schema and lifecycle contributions. It does not rewrite the endpoint's signature verification or event delivery.

In version 1.7.15, disabled subscription orchestration returns before all four built-in Checkout/subscription projection handlers, while the native webhook still invokes `onEvent`. That callback enters the application's existing verified-event dispatcher. Consequently paid and delayed Checkout receipts, invoice lifecycle events and risk events retain their current account/mode/object ownership checks and durable intake ordering. No plugin subscription table or new migration is needed.

The full plugin's `referenceId`/`authorizeReference` supports custom subscription references, but its subscription endpoints also own subscription records, customer lookup and intermediate Checkout redirects. Those endpoints cannot simply be enabled over native purchases: they do not establish the application's immutable purchase terms and Checkout admission proof. Its organization capability additionally requires Better Auth's organization plugin and would introduce another owner for the existing live membership model. These are concrete limits of the selected integration, not a blanket rejection of the package.

```mermaid
flowchart LR
    Stripe[Stripe signed delivery] --> HTTP[Shared webhook HTTP adapter]
    HTTP --> Native[Official plugin signature verification]
    Native -->|verified event| Dispatcher[Application billing dispatcher]
    Native -->|refused signature| Refusal[HTTP 400]
    Dispatcher --> Commerce[Durable commerce intake and fulfillment]
    Dispatcher --> Workspace[Existing workspace subscription projection]
    Dispatcher -->|failure| Retry[HTTP 500 and redelivery]
```

The native endpoint converts `onEvent` failures to HTTP 400. The adapter preserves and rethrows the original application intake failure so the HTTP boundary can retain HTTP 500, trace the failure, and request redelivery. A failed durable intake must never be acknowledged as a successful payment. Refused signatures never reach billing.

## HTTP and runtime composition

Both `POST /api/stripe/webhook` and `POST /api/auth/stripe/webhook` enter the same HTTP adapter and explicitly composed native auth server. The retained address supports existing Stripe configuration. The request is forwarded with its original method, headers and raw body; only the internal route pathname is normalized. Responses are not cached.

The webhook auth plugin is supplied only for webhook requests through application composition. Ordinary signup, login, linking and account updates do not load the Stripe plugin/SDK or install customer synchronization hooks. The webhook path uses signature admission, independently of browser sessions, Turnstile and IP-based user throttles. Billing permission checks for user-initiated mutations remain unchanged.

The existing Stripe client uses fetch transport. The SDK's `workerd`/`worker` export selects asynchronous SubtleCrypto verification for the official endpoint. Local Node HMAC tests establish raw-byte/signature behavior; the local Workers/D1 scenarios also passed using the native application auth factory and canonical billing dispatcher. This establishes local runtime behavior, not deployed delivery.

## Operator setup

Keep one configured webhook destination per environment. Existing deployments may retain `/api/stripe/webhook`; new configuration may use `/api/auth/stripe/webhook`. Do not register both addresses for the same event stream merely because both are supported. Use the configured destination's own signing secret as `STRIPE_WEBHOOK_SECRET` through the existing private configuration boundary. The billing API key and other readiness settings retain their existing meanings. No real provider resource or deployment is created by this code change.

Subscribe to the union of the existing [subscription and commerce event lists](../../packages/saas-server/src/modules/billing/policy/stripe-webhook-events.json). The setup script already derives that union; plugin examples listing only four events are insufficient for this billing model. Required webhooks drive delayed payments, renewals, failed payments, cancellation and risk handling. A browser return never proves payment or grants rights.

A wholly unconfigured template preserves the existing no-op response. Partial configuration, a missing signature or an invalid signature refuses delivery. Application dispatch failures remain retryable; investigate the existing Stripe webhook trace and billing recovery surfaces. This integration does not add an authentication-event or payment reconciliation console.

## Evidence

[The owned Task](../../packages/saas-server/src/modules/identity/auth/.controller/stripe-integration.md) records the exact r1 receipt and remaining integrated checks. The coordinated run passed all 51 Stripe-related unit cases: [native plugin](../../packages/saas-server/src/modules/identity/auth/stripe/webhook.test.ts) 25, [HTTP/trace/retry](../../packages/saas-server/src/runtime/http/webhooks/stripe.test.ts) 16 and [gateway](../../packages/saas-server/src/runtime/http/gateway.test.ts) 10. All seven local Workers/D1 cases passed: [workspace ownership and redelivery](../../tests/integration/auth-stripe-webhook.test.ts) four and [existing webhook route](../../tests/integration/stripe-webhook-route.test.ts) three. These exercise real local signatures and D1 with isolated provider HTTP fixtures.

The broader r1 D1 selection remains failed: 13 passed and 11 failed, attributable to a session-user import defect and an admin fixture's SQL variable limit. The Stripe subset's pass does not establish aggregate acceptance. E2E, build and root validation remain pending; no live Stripe payment, remote webhook delivery or deployed Worker is verified by these local results.
