# Canonical SPA facades

| File | Host-selected export |
| --- | --- |
| [product-app.tsx](product-app.tsx) | Mount the selected `ExampleClientApp` with native `dynamic({ssr:false})` |
| [admin-app.tsx](admin-app.tsx) | Mount the genuine staff `ExampleAdminApp` with the same browser-only boundary |
| [publication-preview.tsx](publication-preview.tsx) | Mount the separate anonymous `ExamplePublicationPreview` |

The native Host and standalone Vite bootstraps import the same app components. Host wrappers keep BrowserRouter out of server rendering; the catch-all routes in the [localized route entry](../../README.md) retain server catalog loading and pass the same locale/messages props.

Product/Admin wrappers supply `AppIntlProvider` around their dynamic entries so native pending callbacks use the selected `Client.Example.loading` copy with the shared Spinner. The lightweight public preview directly mounts its canonical export. Loaded applications retain their own selected providers and routing; descriptor generation and actual browser receiving remain central prerequisites.
