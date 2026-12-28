# Browser and shared feedback copy

| Path | Catalog responsibility |
| --- | --- |
| [example.json](example.json) | Library/preview navigation, three article-resolution states, saved revision, recovery feedback and page metadata |
| [errors.json](errors.json), [validation.json](validation.json) | Selected shared error and form-validation feedback |
| [auth](auth/README.md), [dashboard](dashboard/README.md) | Actual native password refusal and cookie workspace-selection reasons |
| [admin](admin/README.md) | Selected shared entry feedback and remaining original catalog metadata |
| [docs](docs/README.md) | Native docs metadata descriptors |

Provider supply is explicit in [app message scopes](../../../config/i18n/client-scopes.ts). Product selects Example, Errors and Validation; Admin adds only its shell, user/theme controls and account-link scopes. The removed Admin/Promotion feature leaves have no runtime consumer in this app; native feature selection remains in application composition. See the [locale entry](../README.md) for catalog organization.

Native password/workspace refusal keys are translated by the existing server error boundary before transport, so their catalog modules do not require installing Auth or Team UI provider scopes. Client-side forms receive Validation; shell controls receive the selected Admin scopes. New source copy still requires central native source review and generated descriptors; no review state is accepted by this source handoff.
