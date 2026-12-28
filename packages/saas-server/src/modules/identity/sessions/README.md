# Native session identity

[model.ts](model.ts) owns the pure `AppSession` and `SessionTeam` declarations, using native account/membership fields and workspace vocabulary. Pure contracts and principal types import this leaf without following I/O factories or repository barrels. The reader declares this model directly rather than deriving transport identity from an implementation's return type.

[selection.ts](selection.ts) owns current workspace resolution and owner-scoped cookie-session selection. [lifecycle.ts](lifecycle.ts) reuses that factory and adds native deletion and required bearer-cache invalidation, retaining the bounded team refresh policy. All AppSession consumers use the pure model declaration directly. Browser reads still load current D1 identity.

[identity.ts](identity.ts) owns `SessionIdentityReader` and its explicit repository/personal-workspace inputs. It ensures personal provisioning before listing active memberships, resolves custom roles only within their team and uses native workspace ownership rules. The normalized-email compatibility export delegates to [Teams' single email guard](../../teams/policy/email.ts).

[Read/selection composition](../../../composition/identity/session.ts) selects the current database and personal workspace capability; [write lifecycle composition](../../../composition/identity/session-lifecycle.ts) supplies principal-cache effects only for the full account/Team consumers. No placeholder effect stands in for an uninstalled bearer capability. Vinext retains framework cookie/session projection adapters and thin reexports; native contracts do not import framework types. [Cookie-session scope](../auth/cookie-session-scope.ts) supplies trusted HTTP identity to the native current-session reader without process-global request data.

Existing native reader/lifecycle regressions remain beside the Vinext facades and in [account session tests](../../account/sessions.test.ts); moving the implementation does not change their authorization, workspace, persistence or invalidation fixtures.
