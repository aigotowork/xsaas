# Staff screen

[app.tsx](app.tsx) registers the Fieldnotes staff screen with the shared Admin shell. [staff.tsx](staff.tsx) pages accounts with generated RPC and renders loading, errors and results. The [standalone mount](../dev/README.md) and [combined Host](../../host/src/app/%5Blocale%5D/admin/README.md) share this screen; [server assembly](../../server/README.md) owns live authorization.
