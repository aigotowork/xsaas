# Application host routes

This group preserves existing localized production URLs. Its layout passes through children. Dashboard, settings, notifications and Admin keep server admission and mount the same pure React entries used by standalone Vite; those apps own business reads, providers, navigation and messages. OAuth consent remains a native framework page.

| Directory | Runtime owner |
| --- | --- |
| [(dashboard)](<(dashboard)/README.md>) | Product SPA for dashboard, teams, billing and promotions |
| [(settings)](<(settings)/README.md>) | Product SPA for account settings and security |
| [notifications](notifications/README.md) | Product SPA for the personal inbox |
| [(admin)](<(admin)/README.md>) | Admin SPA plus retained native database/mail protocols |
| [oauth](oauth/README.md) | Native OAuth consent and client verification |

Read the [host guide](<../../../../AGENTS.md>) and [application composition model](<../../../../../../../docs/development/application-composition/client-and-admin.md>) for mount, admission and transport responsibilities.
