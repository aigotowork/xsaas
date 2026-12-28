# Publication preview mount

[page.tsx](page.tsx) loads the selected locale catalog and renders the public preview through the [browser facade](../../_components/runtime/publication-preview.tsx). It reads only the preserved native public article operation and supplies no private identity.

The exact former public address is handled by the [Admin route](../../admin/README.md); article publication rules stay in [server](../../../../../../server/README.md).
