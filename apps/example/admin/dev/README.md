# Standalone staff bootstrap

[main.tsx](main.tsx) finds the HTML root, loads the selected catalog and UI styles, then uses the common [development document boundary](../../client/dev/application-entry.tsx). That boundary mounts genuine Admin, Product sign-in or anonymous preview from their canonical exports. It owns no identity policy or API procedure.

The [Admin entry](../README.md) supplies native Vite configuration. Change screen selection in [src](../src/README.md); production mounting belongs to the [Host](../../host/README.md).
