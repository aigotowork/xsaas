# Native route tree

The [localized route boundary]([locale]/README.md) contains the single HTML layout, public home/articles/preview, Product sign-in/dashboard and staff Admin mounts. There is no parallel root layout.

[globals.css](globals.css) imports the shared UI stylesheet; visual primitives stay owned by the UI package. The parent [Host source](../README.md) supplies locale adaptation, while [Host configuration](../../README.md) selects the native app directory and build outputs.
