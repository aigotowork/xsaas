# Selected policy inputs

These inputs select native content and workspace policy. The app does not install a commercial catalog or provide plan/add-on stubs. Persisted plan IDs remain raw strings; interval and add-on snapshot types belong to the shared [subscription model](../../../../packages/saas-server/src/modules/billing/subscriptions/model.ts).

| File | Responsibility |
| --- | --- |
| [seo.ts](seo.ts) | Finite directory, source and sitemap preparation budgets |
| [workspaces.ts](workspaces.ts) | Select native Team workspace policy for member visibility and personal workspace provisioning |
| [public-site](public-site/README.md) | Explicit public/static documentation route projections |

Identity lives in [constants.ts](../constants.ts); the [configuration entry](../README.md) describes consumers. Protocol policy remains owned by the canonical shared server contracts.
