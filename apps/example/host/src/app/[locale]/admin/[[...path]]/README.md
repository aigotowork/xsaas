# Staff catch-all mount

[page.tsx](page.tsx) performs the exact legacy public redirect, then native `requireAdminOrRedirectHome`, loads the selected catalog and renders `ExampleAdminApp` through the canonical Host facade. Native Admin owns its data router/bootstrap; every staff operation independently rechecks live authority.

The [route-group entry](../README.md) explains admission and current integration dependencies. The [runtime facades](../../_components/runtime/README.md) link the common mounting contract; this page declares no operation or independent identity implementation.
