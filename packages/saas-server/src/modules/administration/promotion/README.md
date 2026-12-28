# Promotion administration

`createPromotionAdminService(dependencies): PromotionAdministration` implements the [native contract](contracts.ts). [ports.ts](ports.ts) requires a guarded actor ID, live `AdminIdentity.isLiveAdmin`, Campaigns and lazy Rewards, Codes and discount-resource capabilities. No method looks up a current session, default service, DB binding or provider.

Every operation rechecks the live administrator before domain reads, original issuance replay, mutation or provider construction. Code issuance derives its actor from this facade, never the command body; exact-key history is scoped to the same actor. Campaign and reward rules remain in their owning Promotion services. Resource history uses only the local store, so disabled Stripe collection does not hide original operations. Provider recovery remains lazy and preserves the original operation identity and unknown result.

[Application composition](../../../composition/promotion/administration.ts) selects concrete request adapters. Server pages/actions obtain the authenticated staff ID at their existing guard; the separate Admin API obtains it from its guarded principal and supplies the facade through router context. Public Promotion scopes remain separate. Instances hold request identity only for that request and are never shared across requests.

[service.test.ts](service.test.ts) injects native capabilities to cover live demotion, denied recovery, preserved identities, staff issuance ownership and local history without provider initialization. The current refactor is SOURCE-only; those tests and integrated transport checks have not been run.
