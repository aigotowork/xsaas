# Host mount components

[runtime](runtime/README.md) contains the client-boundary facades used by the dashboard and publication-preview routes. They select the app's canonical React exports and contain no duplicate router or transport implementation.

See the [localized routes](../README.md) for callers. Browser composition lives in the selected app's client/admin roots; Host adapters stay thin.
