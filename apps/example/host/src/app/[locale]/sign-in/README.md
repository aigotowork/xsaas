# Product sign-in mount

[page.tsx](page.tsx) loads the selected catalog and mounts the same Product export used by the [dashboard](../dashboard/README.md). The [identity form](../../../../../client/src/identity.tsx) consumes canonical generated native operations and accepts only local Product/Admin return paths.

It does not implement authentication. Real password identity, closed unselected endpoints and generated subgroup installation remain owned by [server composition](../../../../../server/README.md).
