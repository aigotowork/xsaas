# Admin host route group

The route group adds no URL segment. Its [admin layout](admin/layout.tsx) performs live administrator admission; the localized catchall mounts the same pure React app used by standalone Vite. Business reads, messages, navigation, theme, AntD and query providers belong to that app.

Native database query and streamed mail protocols remain in the [Admin host](admin/README.md). Read the [host guide](<../../../../../AGENTS.md>) for shared adapters and the controller's verification contract.
