# Dashboard catch-all mount

[page.tsx](page.tsx) loads the selected default-locale messages and renders `ExampleClientApp` through its canonical Host facade. Browser business reads use the generated operation inside that app.

Routing/providers remain owned by the client application. The [route-group entry](../README.md) describes deep-link mounting and the [runtime facades](../../_components/runtime/README.md) explain the shared standalone/production export.
