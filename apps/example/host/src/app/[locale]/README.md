# Localized publication routes

[layout.tsx](layout.tsx) validates the selected locale and owns the dynamic HTML boundary and inherited native metadata title from the selected application's site identity. [page.tsx](page.tsx) renders the home publication list from the same in-process library use case used by HTTP.

| Directory | Responsibility |
| --- | --- |
| [_components](_components/README.md) | Thin canonical browser-entry facades |
| [dashboard](dashboard/README.md) | Catch-all mount for the member Product SPA |
| [admin](admin/README.md) | Real staff Admin mount and exact legacy preview redirect |
| [library](library/README.md) | Separate anonymous publication preview |
| [sign-in](sign-in/README.md) | Canonical Product password sign-in entry |
| [docs](docs/README.md) | Published article rendering through native ContentService |

The [route-tree entry](../README.md) owns stylesheet navigation. Business publication rules remain in the selected server composition; client providers belong to each app entry rather than this HTML layout.
