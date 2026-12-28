# Fieldnotes configuration

These inputs bind the shared configuration engine and build tools to Fieldnotes. The [Host](../host/README.md) owns actual bindings; selected capabilities do not depend on incidental credentials.

| Entry | Responsibility |
| --- | --- |
| [definitions.ts](definitions.ts), [contracts.ts](contracts.ts), [resolve.ts](resolve.ts) | Shared definitions, types and resolution |
| [source.ts](source.ts), [server.ts](server.ts) | Selected Worker environment and cached private config |
| [site.ts](site.ts), [auth-origins.ts](auth-origins.ts), [constants.ts](constants.ts) | Site origin, trusted auth origins and app identity |
| [flags.ts](flags.ts), [features](features/README.md) | Browser config projection and shared feature types |
| [cms.ts](cms.ts), [seo.ts](seo.ts), [content-sources.ts](content-sources.ts) | Disabled CMS/indexing and empty file-content selection |
| [Constants](constants/README.md), [i18n](i18n/README.md) | Branding/workspace declarations and locale selection |
